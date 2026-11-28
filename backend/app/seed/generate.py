"""The sample data.

generate(now) builds it in memory, load() writes it, and reset() wipes the
database and refills it. Every date counts back from now, and a fixed random
seed means the same day always gives the same data.
"""

import random
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import Column, Connection, Engine, Integer, MetaData, String, Table, delete, inspect, insert

from app.core import clock
from app.core.db import create_tables
from app.dashboard.periods import month_end, quarter_end, quarter_start
from app.deals.stages import OPEN_STAGES, USUAL_PROBABILITY
from app.seed import names
from app.tables import activities, contacts, deals, organizations, stage_changes

# SQLite's own table of id counters, so a reset starts ids from 1 again.
_sqlite_sequence = Table("sqlite_sequence", MetaData(), Column("name", String), Column("seq", Integer))

COUNTS = {"organizations": 25, "contacts": 80, "deals": 140, "activities": 350}
WON, LOST = 70, 30
OPEN_BY_STAGE = {"new": 13, "qualified": 11, "proposal": 9, "negotiation": 7}


def _months_back(day: date, months: int) -> date:
    index = day.year * 12 + day.month - 1 - months
    first = date(index // 12, index % 12 + 1, 1)
    return min(date(first.year, first.month, min(day.day, month_end(first).day)), month_end(first))


def _domain(website: str | None, org_name: str) -> str:
    if website:
        return website.removeprefix("https://").removeprefix("www.")
    return org_name.lower().replace(" ", "") + ".example"


class _Builder:
    def __init__(self, now: datetime, seed: int):
        self.rng = random.Random(seed)
        self.now = now.astimezone(timezone.utc).replace(microsecond=0)
        self.today = self.now.astimezone().date()
        # Events today happen no later than ten minutes before the hour, so the
        # data stays the same while the end-to-end tests run.
        midnight = datetime.combine(self.today, time()).astimezone().astimezone(timezone.utc)
        self.latest = max(midnight, self.now.replace(minute=0, second=0) - timedelta(minutes=10))
        self.start = min(date(self.today.year - 1, 1, 1), _months_back(self.today, 15))
        self.span = (self.today - self.start).days

    # ---------- Random helpers ----------

    def moment(self, day: date) -> datetime:
        """A time during the working day, in UTC, never later than allowed."""
        minutes = self.rng.randrange(8 * 60, 18 * 60, 5)
        local = datetime.combine(day, time(minutes // 60, minutes % 60)).astimezone()
        return min(local.astimezone(timezone.utc), self.latest)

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
        return int(round(self.rng.triangular(5_000, 90_000, 22_000) / 500)) * 500

    # ---------- The recipe ----------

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

    def build(self) -> dict[str, list[dict]]:
        rng = self.rng

        # Organizations
        orgs = []
        for i, (name, industry, website, notes) in enumerate(names.ORGANIZATIONS, start=1):
            orgs.append({"id": i, "name": name, "website": website, "industry": industry, "notes": notes})

        # Contacts: 3 or so per organization, and 5 with no organization
        per_org = [4] * 5 + [2] * 5 + [3] * 15
        rng.shuffle(per_org)
        people = list(names.PEOPLE)
        rng.shuffle(people)
        people_iter = iter(people)
        people_by_org: dict[int, list[dict]] = {}
        all_contacts = []
        for org, count in zip(orgs, per_org):
            for _ in range(count):
                all_contacts.append({"organization_id": org["id"], "name": next(people_iter)})
        for _ in range(5):
            all_contacts.append({"organization_id": None, "name": next(people_iter)})
        for i, contact in enumerate(all_contacts, start=1):
            org = orgs[contact["organization_id"] - 1] if contact["organization_id"] else None
            first, _, last = contact["name"].partition(" ")
            domain = _domain(org["website"], org["name"]) if org else "mail.example"
            local = (first + "." + last).lower().replace("'", "").replace("á", "a").replace(" ", "")
            contact.update(
                id=i,
                email=f"{local}@{domain}" if rng.random() < 0.9 else None,
                phone=f"+1 555 {rng.randrange(100, 1000):03d} {rng.randrange(1000, 10000):04d}"
                if rng.random() < 0.8
                else None,
                job_title=rng.choice(names.JOB_TITLES),
                status=None,
            )
            if org:
                people_by_org.setdefault(org["id"], []).append(contact)

        # Deals: what each one is
        specs: list[dict] = []
        for close in self.won_close_dates():
            specs.append({"stage": "won", "close_date": close})
        for _ in range(LOST):
            specs.append({"stage": "lost", "close_date": self.rising_day()})
        late_stages = list(OPEN_STAGES)  # one late deal in each open stage
        by_hand = {"qualified": 35, "proposal": 40, "negotiation": 90}
        for stage, count in OPEN_BY_STAGE.items():
            for n in range(count):
                spec: dict = {"stage": stage}
                if n == 0 and stage in late_stages:
                    spec["close_date"] = self.today - timedelta(days=rng.randrange(2, 21))
                elif stage == "new" and n in (1, 2):
                    spec["close_date"] = None
                elif n < count - 1 or stage == "new":
                    spec["close_date"] = self.today + timedelta(days=rng.randrange(1, 91))
                else:
                    spec["close_date"] = self.today + timedelta(days=rng.randrange(91, 151))
                if n == 1 and stage in by_hand:
                    spec["probability"] = by_hand[stage]
                specs.append(spec)

        deal_names = list(names.DEAL_NAMES)
        rng.shuffle(deal_names)
        used: set[tuple[int, str]] = set()
        all_deals, all_changes = [], []
        no_contact = set(rng.sample(range(WON + LOST, len(specs)), 3))  # three open deals with no main contact
        for i, spec in enumerate(specs, start=1):
            org = orgs[rng.randrange(len(orgs))]
            name = deal_names[(i - 1) % len(deal_names)]
            if (org["id"], name) in used:
                name += " phase 2"
            used.add((org["id"], name))
            contact = None if (i - 1) in no_contact else rng.choice(people_by_org[org["id"]])
            stage = spec["stage"]
            close_date = spec.get("close_date")

            # History: New up to the current stage, evenly spaced
            if stage == "won":
                path = [*OPEN_STAGES, "won"]
            elif stage == "lost":
                path = [*OPEN_STAGES[: rng.randrange(1, 5)], "lost"]
            else:
                path = OPEN_STAGES[: OPEN_STAGES.index(stage) + 1]
            if stage in ("won", "lost"):
                end = self.moment(close_date)
                created_day = max(self.start, close_date - timedelta(days=rng.randrange(14, 121)))
                created = min(self.moment(created_day), end)
            else:
                created_day = max(self.start, self.today - timedelta(days=rng.randrange(3, 161)))
                created = self.moment(created_day)
                end = self.between(created, self.latest)
            steps = len(path) - 1
            # Evenly spaced days, at a working-day time, ending at the last change.
            times = sorted(
                min(max(self.moment((created + (end - created) * k / steps).astimezone().date()), created), end)
                for k in range(1, steps)
            ) + [end]
            for k in range(1, steps + 1):
                all_changes.append(
                    {"deal_id": i, "from_stage": path[k - 1], "to_stage": path[k], "changed_at": times[k - 1]}
                )
            all_deals.append(
                {
                    "id": i,
                    "name": name,
                    "organization_id": org["id"],
                    "main_contact_id": contact["id"] if contact else None,
                    "stage": stage,
                    "value": self.value(),
                    "probability": spec.get("probability", USUAL_PROBABILITY[stage]),
                    "close_date": close_date,
                    "created_at": created,
                    "updated_at": end if steps else created,
                }
            )
        for n, change in enumerate(sorted(all_changes, key=lambda c: (c["changed_at"], c["deal_id"])), start=1):
            change["id"] = n

        # Positions: open columns newest first, Won and Lost latest close first
        for stage in [*OPEN_STAGES, "won", "lost"]:
            in_stage = [d for d in all_deals if d["stage"] == stage]
            if stage in OPEN_STAGES:
                in_stage.sort(key=lambda d: (d["created_at"], d["id"]), reverse=True)
            else:
                in_stage.sort(key=lambda d: (d["close_date"], d["id"]), reverse=True)
            for position, deal in enumerate(in_stage):
                deal["position"] = position

        # Statuses: the main contact of every won deal is a customer
        customers = {d["main_contact_id"] for d in all_deals if d["stage"] == "won" and d["main_contact_id"]}
        for contact in all_contacts:
            if contact["id"] in customers:
                contact["status"] = "customer"
            else:
                contact["status"] = rng.choices(["lead", "qualified", "customer"], weights=[50, 35, 15])[0]
        for status in ("lead", "qualified"):
            if not any(c["status"] == status for c in all_contacts):
                next(c for c in all_contacts if c["id"] not in customers and c["status"] != "lead")["status"] = status

        all_activities = self.activities(all_contacts, all_deals)

        # Created times: before anything that refers to the record
        first_use: dict[tuple[str, int], datetime] = {}

        def used_at(kind: str, record_id: int | None, at: datetime) -> None:
            if record_id is not None:
                key = (kind, record_id)
                first_use[key] = min(first_use.get(key, at), at)

        for deal in all_deals:
            used_at("org", deal["organization_id"], deal["created_at"])
            used_at("contact", deal["main_contact_id"], deal["created_at"])
        for activity in all_activities:
            used_at("contact", activity["contact_id"], activity["occurred_at"])
        for contact in all_contacts:
            own = self.moment(self.start + timedelta(days=rng.randrange(max(1, min(400, self.span)))))
            contact["created_at"] = min(own, first_use.get(("contact", contact["id"]), own))
            contact["updated_at"] = contact["created_at"]
            used_at("org", contact["organization_id"], contact["created_at"])
        for org in orgs:
            own = self.moment(self.start + timedelta(days=rng.randrange(30)))
            org["created_at"] = min(own, first_use.get(("org", org["id"]), own))
            org["updated_at"] = org["created_at"]

        return {
            "organizations": orgs,
            "contacts": all_contacts,
            "deals": all_deals,
            "stage_changes": all_changes,
            "activities": all_activities,
        }

    def activities(self, all_contacts: list[dict], all_deals: list[dict]) -> list[dict]:
        rng = self.rng
        today = self.today
        contacts_by_id = {c["id"]: c for c in all_contacts}
        with_org = [c for c in all_contacts if c["organization_id"]]
        open_deals = [d for d in all_deals if d["stage"] in OPEN_STAGES]
        result: list[dict] = []

        def text(kind: str, first: str) -> str:
            template = rng.choice({"call": names.CALLS, "email": names.EMAILS, "note": names.NOTES}[kind])
            return template.format(first=first, topic=rng.choice(names.TOPICS))

        def first_name(contact_id: int | None) -> str:
            return contacts_by_id[contact_id]["name"].split(" ")[0] if contact_id else "them"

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
            candidates = [d for d in open_deals if d["created_at"] <= occurred]
            if n % 2 == 0 and candidates:
                deal = rng.choice(candidates)
                subject = {"deal_id": deal["id"], "contact_id": None}
            else:
                subject = {"deal_id": None, "contact_id": rng.choice(with_org)["id"]}
            result.append(
                {
                    "type": rng.choice(["call", "email", "note"]),
                    "description": tasks[n % len(tasks)],
                    "occurred_at": occurred,
                    "follow_up_date": due,
                    "follow_up_done": done,
                    **subject,
                }
            )

        # The rest: about 60% on deals and 40% on contacts
        on_deals_total = round(COUNTS["activities"] * 0.6)
        on_deals = on_deals_total - sum(1 for a in result if a["deal_id"])
        weighted = [d for d in all_deals for _ in range(2 if d["stage"] in OPEN_STAGES else 1)]
        for _ in range(on_deals):
            deal = rng.choice(weighted)
            end = self.moment(deal["close_date"]) if deal["stage"] in ("won", "lost") else self.latest
            kind = rng.choices(["call", "email", "note"], weights=[35, 35, 30])[0]
            result.append(
                {
                    "type": kind,
                    "description": text(kind, first_name(deal["main_contact_id"])),
                    "occurred_at": self.between(deal["created_at"], max(end, deal["created_at"])),
                    "follow_up_date": None,
                    "follow_up_done": False,
                    "deal_id": deal["id"],
                    "contact_id": None,
                }
            )
        while len(result) < COUNTS["activities"]:
            contact = rng.choice(all_contacts)
            kind = rng.choices(["call", "email", "note"], weights=[35, 35, 30])[0]
            day = self.rising_day()
            result.append(
                {
                    "type": kind,
                    "description": text(kind, contact["name"].split(" ")[0]),
                    "occurred_at": self.moment(day),
                    "follow_up_date": None,
                    "follow_up_done": False,
                    "deal_id": None,
                    "contact_id": contact["id"],
                }
            )

        result.sort(key=lambda a: a["occurred_at"])
        for n, activity in enumerate(result, start=1):
            activity["id"] = n
            activity["created_at"] = activity["occurred_at"]
            activity["updated_at"] = activity["occurred_at"]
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
