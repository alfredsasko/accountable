"""Made-up names and wording for the sample data. Websites use .example
addresses, so none of them are real."""

# (name, industry, website or None, notes or None)
ORGANIZATIONS = [
    ("Halden Freight", "Logistics", "haldenfreight.example", "Runs 40 vans across the north. Fleet manager decides."),
    ("Tamsin Logistics", "Logistics", "tamsinlogistics.example", None),
    ("Northwind Haulage", "Logistics", "https://northwindhaulage.example", None),
    ("Corran Shipping", "Logistics", "corranshipping.example", "Prefers email over calls."),
    ("Ostara Health", "Healthcare", "ostarahealth.example", "Three clinics, a fourth opening in spring."),
    ("Ashby Clinics", "Healthcare", "ashbyclinics.example", None),
    ("Brightwater Dental", "Healthcare", "www.brightwaterdental.example", None),
    ("Redfern Labs", "Healthcare", "redfernlabs.example", "Lab team reports to the research director."),
    ("Fenwick Retail", "Retail", "fenwickretail.example", None),
    ("Driftwood Outdoor", "Retail", "driftwoodoutdoor.example", "Busy season is March to August."),
    ("Larkspur Foods", "Retail", "larkspurfoods.example", None),
    ("Marlow Home", "Retail", None, None),
    ("Westmere Schools", "Education", "westmereschools.example", "Budget is set each April."),
    ("Hollin College", "Education", "hollincollege.example", None),
    ("Kestrel Academy", "Education", "https://kestrelacademy.example", None),
    ("Pinecrest Hotels", "Hospitality", "pinecresthotels.example", "Six hotels. Head office signs every contract."),
    ("Saltmarsh Brewing", "Hospitality", "saltmarshbrewing.example", None),
    ("Vantage Lofts", "Hospitality", "vantagelofts.example", None),
    ("Ulverston Steel", "Manufacturing", "ulverstonsteel.example", "Long sales cycle. Safety sign-off needed."),
    ("Meridian Tooling", "Manufacturing", "meridiantooling.example", None),
    ("Quillfield Press", "Manufacturing", "quillfieldpress.example", None),
    ("Caldera Energy", "Manufacturing", None, "Introduced by Yarrow Software."),
    ("Yarrow Software", "Technology", "yarrowsoftware.example", None),
    ("Corvo Analytics", "Technology", "corvoanalytics.example", None),
    ("Elmstead Data", "Technology", "elmsteaddata.example", None),
]

PEOPLE = [
    "Mara Okafor", "Dev Raman", "Hannah Cole", "Lena Fischer", "Priya Nair", "Owen Price", "Tomás Ruiz",
    "Sam Whitlow", "Iris Bell", "Jonah Reyes", "Ruth Adeyemi", "Karl Brandt", "Chloe Martin", "Ben Hollis",
    "Sofia Lund", "Grace Holt", "Aiden Shaw", "Felix Moreau", "Nadia Park", "Eli Varga", "Maya Lindqvist",
    "Jane Park", "Omar Haddad", "Lucy Brennan", "Marcus Webb", "Anika Patel", "Theo Grant", "Rosa Delgado",
    "Kenji Watanabe", "Fiona Walsh", "Isaac Mensah", "Clara Novak", "Daniel Osei", "Emma Larsen", "Hugo Bernard",
    "Leila Farah", "Victor Hale", "Zoe Mitchell", "Arjun Mehta", "Bianca Rossi", "Callum Reid", "Dina Kovacs",
    "Ethan Cross", "Freya Holm", "Gabriel Silva", "Hana Sato", "Ivan Petrov", "Julia Weber", "Kofi Asante",
    "Laura Byrne", "Mateo Garcia", "Nina Johansson", "Oscar Lindgren", "Paula Moreno", "Quinn Foster",
    "Rahul Iyer", "Sara Ahmed", "Tobias Klein", "Uma Desai", "Vera Sokolova", "Will Turner", "Yara Nasser",
    "Adam Fraser", "Bella Costa", "Conor Doyle", "Daria Popescu", "Elliot Shaw", "Farah Siddiqui", "George Lam",
    "Helena Vogt", "Ines Duarte", "Jakub Nowak", "Kira Ivanova", "Liam O'Neill", "Mira Halvorsen", "Noah Brooks",
    "Olivia Grant", "Pedro Alves", "Rhea Kapoor", "Simon Ferris",
]

JOB_TITLES = [
    "Operations Director", "Fleet Manager", "Head of IT", "Finance Director", "Procurement Lead", "CTO",
    "Practice Manager", "Office Manager", "General Manager", "IT Lead", "Head of Operations", "Owner",
    "Research Director", "Facilities Manager", "Commercial Director", "Project Manager", None, None,
]

DEAL_NAMES = [
    "Fleet telematics pilot", "Patient portal upgrade", "Clinic booking", "Warehouse scanners", "Campus Wi-Fi refresh",
    "Brewery ERP scoping", "Loyalty app", "Grid analytics trial", "Print workflow", "Trail map licensing",
    "Branch kiosks", "Steel yard sensors", "Menu analytics", "Tenant portal", "Hotel booking engine",
    "Tooling maintenance app", "Lab data platform", "Route planning suite", "Store traffic sensors",
    "Payroll integration", "Donor CRM", "Field service app", "Recipe costing", "Dental imaging storage",
    "Analytics seats", "Kiln monitoring", "Guest Wi-Fi rollout", "Fleet maintenance contract",
    "Compliance reporting", "E-commerce replatform", "Scheduling suite", "Data warehouse", "Taproom POS",
    "Cold-chain tracking", "Annual support renewal", "Network refresh", "Telehealth licences", "Press automation",
    "Lease management", "Dental CRM", "Gate access system", "Reporting suite", "Card terminal upgrade",
    "Brewery sensors", "Inventory sync", "Smart meters", "Front desk kiosks", "Lab LIMS licences",
    "Clinic tablets", "Pricing tool", "Yard cameras", "Event booking", "Billing migration", "Signage network",
    "Driver app", "Energy dashboard", "Visitor management", "Staff rostering", "Asset tracking", "Help desk seats",
    "Backup service", "Training portal", "Room sensors", "Supplier portal", "Order tracking",
]

TOPICS = [
    "route planning for 40 vans", "a pilot in one clinic", "moving off spreadsheets", "a three-year licence",
    "the reporting add-on", "single sign-on", "an on-site install", "monthly billing", "the mobile app",
    "training for the whole team",
]

CALLS = [
    "Intro call. Interested in {topic}.",
    "Talked through rollout dates. They want to start next month.",
    "Went over the pricing tiers with {first}.",
    "Checked in on the pilot. Going well so far.",
    "Call with procurement about payment terms.",
    "Walked {first} through the demo again for their manager.",
    "Discussed the timeline. Decision expected after the budget review.",
    "Quick call to confirm who signs off.",
    "Talked about {topic}. Asked for a written summary.",
    "Answered questions about data security.",
]

EMAILS = [
    "Sent the licence breakdown and the support terms.",
    "Shared a case study and the pricing sheet.",
    "Sent the revised quote.",
    "Followed up on the proposal.",
    "Sent a summary of today's call to {first}.",
    "Emailed the onboarding plan.",
    "Sent the contract for review.",
    "Replied with answers on {topic}.",
    "Sent references from two similar customers.",
    "Shared the implementation timeline.",
]

NOTES = [
    "Budget approved for next quarter. Decision after the board meeting.",
    "They're comparing us with two other vendors.",
    "{first} is the champion. Finance needs convincing.",
    "Wants {topic} before committing.",
    "Met at the trade show. Good fit.",
    "Renewal comes up in the spring.",
    "Asked for a discount for a two-year term.",
    "Their current system goes out of support next year.",
    "New contact after a reorganization.",
    "Prefers short meetings in the morning.",
]

FOLLOW_UPS = [
    "Send the revised quote",
    "Call about the booking timeline",
    "Chase the signed order form",
    "Confirm the start date",
    "Demo the platform to the lab team",
    "Email pricing for the extra seats",
    "Send the renewal paperwork",
    "Check in after the board meeting",
    "Book the onboarding session",
    "Ask for a reference call",
    "Share the security questionnaire",
    "Follow up on the trial results",
    "Send the updated contract",
    "Call to agree the rollout plan",
    "Confirm who signs the order",
    "Send a case study",
    "Check the budget is approved",
    "Arrange a site visit",
    "Reply about payment terms",
    "Send the meeting summary",
    "Plan the training dates",
    "Check how the pilot is going",
    "Send the discount proposal",
    "Confirm the install date",
    "Ask about next year's budget",
    "Send the invoice details",
    "Call about the extra licences",
    "Chase the purchase order",
    "Send the data migration plan",
    "Check in on the renewal",
]
