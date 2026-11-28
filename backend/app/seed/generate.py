"""The sample data.

generate(now) builds it in memory, load() writes it, and reset() wipes the
database and refills it. Every date counts back from now, and a fixed random
seed means the same day always gives the same data.
"""

import random
from dataclasses import asdict, dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from itertools import pairwise

from sqlalchemy import Column, Connection, Engine, Integer, MetaData, String, Table, delete, insert, inspect

from app.core import clock
from app.core.db import create_tables
from app.dashboard.periods import month_end, quarter_end, quarter_start
from app.deals.stages import CLOSED_STAGES, OPEN_STAGES, STAGES, USUAL_PROBABILITY
from app.seed import names
from app.tables import activities, contacts, deals, organizations, stage_changes

# SQLite's own table of id counters, so a reset starts ids from 1 again.
_sqlite_sequence = Table("sqlite_sequence", MetaData(), Column("name", String), Column("seq", Integer))

COUNTS = {"organizations": 25, "contacts": 80, "deals": 140, "activities": 350}
WON, LOST = 70, 30
OPEN_BY_STAGE = {"new": 13, "qualified": 11, "proposal": 9, "negotiation": 7}
# The second deal in these stages has a probability set by hand.
PROBABILITY_BY_HAND = {"qualified": 35, "proposal": 40, "negotiation": 90}


# ---------- Records, as rows of their tables ----------
# Fields marked init=False are filled in by a later step of the recipe.


@dataclass
class Organization:
    id: int
    name: str
    website: str | None
    industry: str
    notes: str | None
    created_at: datetime = field(init=False)
    updated_at: datetime = field(init=False)


@dataclass
class Contact:
    id: int
    organization_id: int | None
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    status: str = field(init=False)
    created_at: datetime = field(init=False)
    updated_at: datetime = field(init=False)


@dataclass
class Deal:
    id: int
    name: str
    organization_id: int
    main_contact_id: int | None
    stage: str
    value: int
    probability: int
    close_date: date | None
    created_at: datetime
    updated_at: datetime
    position: int = field(init=False)


@dataclass
class StageChange:
    deal_id: int
    from_stage: str
    to_stage: str
    changed_at: datetime
    id: int = field(init=False)


@dataclass
class Activity:
    type: str
    description: str
    occurred_at: datetime
    follow_up_date: date | None
    follow_up_done: bool
    deal_id: int | None
    contact_id: int | None
    id: int = field(init=False)
    created_at: datetime = field(init=False)
    updated_at: datetime = field(init=False)


@dataclass
class DealSpec:
    """What a deal will be, before it's built."""

    stage: str
    close_date: date | None
    probability: int


def _months_back(day: date, months: int) -> date:
    index = day.year * 12 + day.month - 1 - months
    first = date(index // 12, index % 12 + 1, 1)
    return min(date(first.year, first.month, min(day.day, month_end(first).day)), month_end(first))


def _domain(website: str | None, org_name: str) -> str:
    if website:
        return website.removeprefix("https://").removeprefix("www.")
    return org_name.lower().replace(" ", "") + ".example"


def _organizations() -> list[Organization]:
    return [
        Organization(id=i, name=name, website=website, industry=industry, notes=notes)
        for i, (name, industry, website, notes) in enumerate(names.ORGANIZATIONS, start=1)
    ]


def _set_positions(all_deals: list[Deal]) -> None:
    """Open columns newest first, Won and Lost latest close first."""
    for stage in STAGES:
        in_stage = [d for d in all_deals if d.stage == stage]
        if stage in OPEN_STAGES:
            in_stage.sort(key=lambda d: (d.created_at, d.id), reverse=True)
        else:
            in_stage.sort(key=lambda d: (d.close_date, d.id), reverse=True)
        for position, deal in enumerate(in_stage):
            deal.position = position


class _Builder:
    def __init__(self, now: datetime, seed: int):
        self.rng = random.Random(seed)
        self.now = now.astimezone(UTC).replace(microsecond=0)
        self.today = self.now.astimezone().date()
        # Events today happen no later than ten minutes before the hour, so the
        # data stays the same while the end-to-end tests run.
        midnight = datetime.combine(self.today, time()).astimezone().astimezone(UTC)
        self.latest = max(midnight, self.now.replace(minute=0, second=0) - timedelta(minutes=10))
        self.start = min(date(self.today.year - 1, 1, 1), _months_back(self.today, 15))
        self.span = (self.today - self.start).days

    # ---------- Random helpers ----------

    def moment(self, day: date) -> datetime:
        """A time during the working day, in UTC, never later than allowed."""
        minutes = self.rng.randrange(8 * 60, 18 * 60, 5)
        local = datetime.combine(day, time(minutes // 60, minutes % 60)).astimezone()
        return min(local.astimezone(UTC), self.latest)

    def between(self, first: datetime, last: datetime) -> datetime:
        """A working-day time from first to last."""
        if last <= first:
            return first
        first_day, last_day = first.astimezone().date(), last.astimezone().date()
        day = first_day + timedelta(days=self.rng.randrange((last_day - first_day).days + 1))
        return min(max(self.moment(day), first), last)

    def rising_day(self) -> date:
        """A day from the start to today, more likely the more recent it is."""
        while True:
            x = self.rng.random()
            if self.rng.random() < 0.25 + 0.75 * x:
                return self.start + timedelta(days=int(x * self.span))

    def value(self) -> int:
        return round(self.rng.triangular(5_000, 90_000, 22_000) / 500) * 500

    # ---------- The recipe ----------
    # The steps run in a fixed order: each draws from the same random sequence,
    # so reordering them would change the data.

    def build(self) -> dict[str, list[dict]]:
        orgs = _organizations()
        all_contacts = self.contacts(orgs)
        all_deals, all_changes = self.deals(orgs, all_contacts)
        _set_positions(all_deals)
        self.set_statuses(all_contacts, all_deals)
        all_activities = self.activities(all_contacts, all_deals)
        self.set_created_times(orgs, all_contacts, all_deals, all_activities)
        return {
            "organizations": [asdict(o) for o in orgs],
            "contacts": [asdict(c) for c in all_contacts],
            "deals": [asdict(d) for d in all_deals],
            "stage_changes": [asdict(c) for c in all_changes],
            "activities": [asdict(a) for a in all_activities],
        }

    def contacts(self, orgs: list[Organization]) -> list[Contact]:
        """3 or so per organization, and 5 with no organization."""
        per_org = [4] * 5 + [2] * 5 + [3] * 15
        self.rng.shuffle(per_org)
        people = list(names.PEOPLE)
        self.rng.shuffle(people)
        homes: list[Organization | None] = [org for org, count in zip(orgs, per_org) for _ in range(count)]
        homes += [None] * 5
        return [self.contact(i, name, org) for i, (org, name) in enumerate(zip(homes, people), start=1)]

    def contact(self, contact_id: int, name: str, org: Organization | None) -> Contact:
        rng = self.rng
        first, _, last = name.partition(" ")
        domain = _domain(org.website, org.name) if org else "mail.example"
        local = (first + "." + last).lower().replace("'", "").replace("á", "a").replace(" ", "")
        email = f"{local}@{domain}" if rng.random() < 0.9 else None
        phone = (
            f"+1 555 {rng.randrange(100, 1000):03d} {rng.randrange(1000, 10000):04d}" if rng.random() < 0.8 else None
        )
        return Contact(
            id=contact_id,
            organization_id=org.id if org else None,
            name=name,
            email=email,
            phone=phone,
            job_title=rng.choice(names.JOB_TITLES),
        )

    def won_close_dates(self) -> list[date]:
        dates = []
        # At least one win in every month of last year
        year = self.today.year - 1
        for month in range(1, 13):
            first = date(year, month, 1)
            dates.append(first + timedelta(days=self.rng.randrange(month_end(first).day)))
        # One in most weeks of this quarter, and one today
        week_start = quarter_start(self.today)
        while week_start <= self.today:
            week_end = min(week_start + timedelta(days=6 - week_start.weekday()), self.today - timedelta(days=1))
            if week_end >= week_start and self.rng.random() < 0.8:
                dates.append(week_start + timedelta(days=self.rng.randrange((week_end - week_start).days + 1)))
            week_start = week_start + timedelta(days=7 - week_start.weekday())
        dates.append(self.today)
        # The rest spread with a weight that rises over time
        while len(dates) < WON:
            dates.append(self.rising_day())
        return dates[:WON]

    def deal_specs(self) -> list[DealSpec]:
        specs = [DealSpec("won", close, USUAL_PROBABILITY["won"]) for close in self.won_close_dates()]
        specs += [DealSpec("lost", self.rising_day(), USUAL_PROBABILITY["lost"]) for _ in range(LOST)]
        for stage, count in OPEN_BY_STAGE.items():
            specs += [self.open_deal_spec(stage, n, count) for n in range(count)]
        return specs

    def open_deal_spec(self, stage: str, n: int, count: int) -> DealSpec:
        """The nth of count open deals in the stage: one late, two in New with no
        close date, and the last beyond 90 days."""
        rng = self.rng
        if n == 0:
            close_date = self.today - timedelta(days=rng.randrange(2, 21))
        elif stage == "new" and n in (1, 2):
            close_date = None
        elif n < count - 1 or stage == "new":
            close_date = self.today + timedelta(days=rng.randrange(1, 91))
        else:
            close_date = self.today + timedelta(days=rng.randrange(91, 151))
        by_hand = n == 1 and stage in PROBABILITY_BY_HAND
        probability = PROBABILITY_BY_HAND[stage] if by_hand else USUAL_PROBABILITY[stage]
        return DealSpec(stage, close_date, probability)

    def deals(self, orgs: list[Organization], all_contacts: list[Contact]) -> tuple[list[Deal], list[StageChange]]:
        rng = self.rng
        specs = self.deal_specs()
        people_by_org: dict[int, list[Contact]] = {}
        for contact in all_contacts:
            if contact.organization_id is not None:
                people_by_org.setdefault(contact.organization_id, []).append(contact)
        deal_names = list(names.DEAL_NAMES)
        rng.shuffle(deal_names)
        used: set[tuple[int, str]] = set()
        all_deals: list[Deal] = []
        all_changes: list[StageChange] = []
        no_contact = set(rng.sample(range(WON + LOST, len(specs)), 3))  # three open deals with no main contact
        for i, spec in enumerate(specs, start=1):
            org = orgs[rng.randrange(len(orgs))]
            name = deal_names[(i - 1) % len(deal_names)]
            if (org.id, name) in used:
                name += " phase 2"
            used.add((org.id, name))
            contact = None if (i - 1) in no_contact else rng.choice(people_by_org[org.id])
            created, changes = self.history(i, spec)
            all_changes += changes
            all_deals.append(
                Deal(
                    id=i,
                    name=name,
                    organization_id=org.id,
                    main_contact_id=contact.id if contact else None,
                    stage=spec.stage,
                    value=self.value(),
                    probability=spec.probability,
                    close_date=spec.close_date,
                    created_at=created,
                    updated_at=changes[-1].changed_at if changes else created,
                )
            )
        for n, change in enumerate(sorted(all_changes, key=lambda c: (c.changed_at, c.deal_id)), start=1):
            change.id = n
        return all_deals, all_changes

    def history(self, deal_id: int, spec: DealSpec) -> tuple[datetime, list[StageChange]]:
        """When the deal was created, and its stage changes from New up to its
        stage, evenly spaced."""
        path = self.stage_path(spec.stage)
        created, end = self.lifetime(spec)
        steps = len(path) - 1
        # Evenly spaced days, at a working-day time, ending at the last change.
        times = sorted(
            min(max(self.moment((created + (end - created) * k / steps).astimezone().date()), created), end)
            for k in range(1, steps)
        ) + [end]
        return created, [
            StageChange(deal_id=deal_id, from_stage=before, to_stage=after, changed_at=at)
            for (before, after), at in zip(pairwise(path), times)
        ]

    def stage_path(self, stage: str) -> list[str]:
        if stage == "won":
            return [*OPEN_STAGES, "won"]
        if stage == "lost":
            return [*OPEN_STAGES[: self.rng.randrange(1, 5)], "lost"]
        return OPEN_STAGES[: OPEN_STAGES.index(stage) + 1]

    def lifetime(self, spec: DealSpec) -> tuple[datetime, datetime]:
        """When the deal was created, and when it reached its stage."""
        if spec.stage in CLOSED_STAGES and spec.close_date is not None:
            end = self.moment(spec.close_date)
            created_day = max(self.start, spec.close_date - timedelta(days=self.rng.randrange(14, 121)))
            return min(self.moment(created_day), end), end
        created_day = max(self.start, self.today - timedelta(days=self.rng.randrange(3, 161)))
        created = self.moment(created_day)
        return created, self.between(created, self.latest)

    def set_statuses(self, all_contacts: list[Contact], all_deals: list[Deal]) -> None:
        """The main contact of every won deal is a customer, and every status appears."""
        customers = {d.main_contact_id for d in all_deals if d.stage == "won" and d.main_contact_id}
        for contact in all_contacts:
            if contact.id in customers:
                contact.status = "customer"
            else:
                contact.status = self.rng.choices(["lead", "qualified", "customer"], weights=[50, 35, 15])[0]
        for status in ("lead", "qualified"):
            if not any(c.status == status for c in all_contacts):
                next(c for c in all_contacts if c.id not in customers and c.status != "lead").status = status

    def set_created_times(
        self,
        orgs: list[Organization],
        all_contacts: list[Contact],
        all_deals: list[Deal],
        all_activities: list[Activity],
    ) -> None:
        """Before anything that refers to the record."""
        first_use: dict[tuple[str, int], datetime] = {}

        def used_at(kind: str, record_id: int | None, at: datetime) -> None:
            if record_id is not None:
                key = (kind, record_id)
                first_use[key] = min(first_use.get(key, at), at)

        for deal in all_deals:
            used_at("org", deal.organization_id, deal.created_at)
            used_at("contact", deal.main_contact_id, deal.created_at)
        for activity in all_activities:
            used_at("contact", activity.contact_id, activity.occurred_at)
        for contact in all_contacts:
            own = self.moment(self.start + timedelta(days=self.rng.randrange(max(1, min(400, self.span)))))
            contact.created_at = min(own, first_use.get(("contact", contact.id), own))
            contact.updated_at = contact.created_at
            used_at("org", contact.organization_id, contact.created_at)
        for org in orgs:
            own = self.moment(self.start + timedelta(days=self.rng.randrange(30)))
            org.created_at = min(own, first_use.get(("org", org.id), own))
            org.updated_at = org.created_at

    def activities(self, all_contacts: list[Contact], all_deals: list[Deal]) -> list[Activity]:
        rng = self.rng
        today = self.today
        contacts_by_id = {c.id: c for c in all_contacts}
        with_org = [c for c in all_contacts if c.organization_id]
        open_deals = [d for d in all_deals if d.stage in OPEN_STAGES]
        result: list[Activity] = []

        def text(kind: str, first: str) -> str:
            template = rng.choice({"call": names.CALLS, "email": names.EMAILS, "note": names.NOTES}[kind])
            return template.format(first=first, topic=rng.choice(names.TOPICS))

        def first_name(contact_id: int | None) -> str:
            return contacts_by_id[contact_id].name.split(" ")[0] if contact_id else "them"

        # Follow-ups: overdue, due today, later this week, month and quarter, and done
        sunday = today + timedelta(days=6 - today.weekday())
        month_last = month_end(today)
        quarter_last = quarter_end(today)
        follow_up_dates: list[tuple[date, bool]] = []
        for days in rng.sample(range(1, 16), 5):
            follow_up_dates.append((today - timedelta(days=days), False))
        follow_up_dates.append((today, False))
        for first, last in [
            (today + timedelta(days=1), sunday),
            (sunday + timedelta(days=1), month_last),
            (max(month_last, sunday) + timedelta(days=1), quarter_last),
            (quarter_last + timedelta(days=1), quarter_last + timedelta(days=30)),
        ]:
            room = (last - first).days + 1
            for days in sorted(rng.sample(range(max(0, room)), min(3, max(0, room)))):
                follow_up_dates.append((first + timedelta(days=days), False))
        for _ in range(15):
            follow_up_dates.append((today - timedelta(days=rng.randrange(1, 61)), True))

        tasks = list(names.FOLLOW_UPS)
        rng.shuffle(tasks)
        for n, (due, done) in enumerate(follow_up_dates):
            if due > today:
                occurred = self.moment(today - timedelta(days=rng.randrange(0, 7)))
            else:
                occurred = self.moment(due - timedelta(days=rng.randrange(1, 11)))
            candidates = [d for d in open_deals if d.created_at <= occurred]
            if n % 2 == 0 and candidates:
                deal_id, contact_id = rng.choice(candidates).id, None
            else:
                deal_id, contact_id = None, rng.choice(with_org).id
            result.append(
                Activity(
                    type=rng.choice(["call", "email", "note"]),
                    description=tasks[n % len(tasks)],
                    occurred_at=occurred,
                    follow_up_date=due,
                    follow_up_done=done,
                    deal_id=deal_id,
                    contact_id=contact_id,
                )
            )

        # The rest: about 60% on deals and 40% on contacts
        on_deals_total = round(COUNTS["activities"] * 0.6)
        on_deals = on_deals_total - sum(1 for a in result if a.deal_id)
        weighted = [d for d in all_deals for _ in range(2 if d.stage in OPEN_STAGES else 1)]
        for _ in range(on_deals):
            deal = rng.choice(weighted)
            closed = deal.stage in CLOSED_STAGES and deal.close_date is not None
            end = self.moment(deal.close_date) if closed else self.latest
            kind = rng.choices(["call", "email", "note"], weights=[35, 35, 30])[0]
            result.append(
                Activity(
                    type=kind,
                    description=text(kind, first_name(deal.main_contact_id)),
                    occurred_at=self.between(deal.created_at, max(end, deal.created_at)),
                    follow_up_date=None,
                    follow_up_done=False,
                    deal_id=deal.id,
                    contact_id=None,
                )
            )
        while len(result) < COUNTS["activities"]:
            contact = rng.choice(all_contacts)
            kind = rng.choices(["call", "email", "note"], weights=[35, 35, 30])[0]
            day = self.rising_day()
            result.append(
                Activity(
                    type=kind,
                    description=text(kind, contact.name.split(" ")[0]),
                    occurred_at=self.moment(day),
                    follow_up_date=None,
                    follow_up_done=False,
                    deal_id=None,
                    contact_id=contact.id,
                )
            )

        result.sort(key=lambda a: a.occurred_at)
        for n, activity in enumerate(result, start=1):
            activity.id = n
            activity.created_at = activity.occurred_at
            activity.updated_at = activity.occurred_at
        return result


def generate(now: datetime, seed: int = 42) -> dict[str, list[dict]]:
    """Builds the sample data in memory, counting back from now."""
    return _Builder(now, seed).build()


def load(conn: Connection, data: dict[str, list[dict]]) -> None:
    """Inserts the data, in the order the links need."""
    for table in (organizations, contacts, deals, stage_changes, activities):
        rows = data[table.name]
        if rows:
            conn.execute(insert(table), rows)


def wipe(conn: Connection) -> None:
    """Deletes every record and starts ids from 1 again."""
    for table in (activities, stage_changes, deals, contacts, organizations):
        conn.execute(delete(table))
    if inspect(conn).has_table("sqlite_sequence"):
        conn.execute(delete(_sqlite_sequence))


def refill(conn: Connection) -> dict[str, int]:
    """Wipes the database and loads fresh sample data, in the caller's transaction."""
    wipe(conn)
    data = generate(clock.now())
    load(conn, data)
    return {key: len(data[key]) for key in COUNTS}


def reset(engine: Engine) -> dict[str, int]:
    """Wipes the database and refills it. Run by `npm run seed`."""
    create_tables(engine)
    with engine.begin() as conn:
        return refill(conn)
