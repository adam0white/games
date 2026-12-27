"""Build a public opening for the forty roles with assignments in one-cast-1.

The registry also contains reference-only characters and later game proposals.
Neither table order nor a mention in the registry grants portable admission.
"""
import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TRAITS = "honesty emotionality extraversion agreeableness conscientiousness openness".split()
VALUES = "benevolence universalism tradition conformity security achievement power hedonism stimulation selfDirection".split()
ASSIGNMENTS = {
    'hf.cast.zeynep.pass': ('canteen cold station', 'daytime meal placement'),
    'hf.cast.dilan.murmur': ('local parcel round', 'depot sorting assignment'),
    'hf.cast.derya.stairwell': ('ward night shift', 'qualified nursing relief shift'),
    'hf.cast.selin.voice': ('office records desk', 'office correspondence desk'),
    'hf.cast.halil.voice': ('bench repairs', 'repair estimates'),
    'hf.cast.riza.voice': ('bread-delivery help', 'tea-house errands'),
    'hf.cast.hacer.voice': ('neighbour meal help', 'neighbour shopping help'),
    'hf.cast.osman.voice': ('market stall', 'supplier orders'),
    'hf.cast.selim.pass': ('grill station', 'grill preparation'),
    'hf.cast.dilek.pass': ('cold station', 'shared-kitchen planning'),
    'hf.cast.rafi.pass': ('dish station', 'supervised repair preparation'),
    'hf.cast.hulya.pass': ('oven station', 'catered meal preparation'),
    'hf.cast.nermin.goodhands': ('placement interviews', 'placement scheduling'),
    'hf.cast.hatice.hearsay': ('tea garden service', 'household meal preparation'),
    'hf.cast.aylin.murmur': ('school kitchen', 'private meal preparation'),
    'hf.cast.ece.murmur': ('courier round', 'depot logistics desk'),
    'hf.cast.murat.murmur': ('depot sorting supervision', 'depot dispatch supervision'),
    'hf.cast.burak.stairwell': ('accounts ledger', 'invoice reconciliation'),
    'hf.cast.sevim.stairwell': ('volunteer reading tutor', 'volunteer practical-writing tutor'),
    'hf.cast.tarik.stairwell': ('retired routine', 'voluntary ferry-history notes'),
    'hf.cast.tamar.rope': ('climbing instruction', 'route safety preparation'),
    'hf.cast.oskar.rope': ('photography assignment', 'photograph editing'),
    'hf.cast.nell.rope': ('library desk', 'library shelving'),
    'hf.cast.bilal.rope': ('maintenance inspection', 'maintenance repair assignment'),
    'hf.cast.wren.rope': ('field observation', 'ecology survey preparation'),
    'hf.cast.dai.glance': ('dam inspection', 'dam records'),
    'hf.cast.callum.glance': ('dam observation round', 'dam gauge records'),
    'hf.cast.nerys.glance': ('inn service', 'inn stores'),
    'hf.cast.nora.smallworks': ('repair design', 'repair making'),
    'hf.cast.sam.smallworks': ('supervised repair bench', 'kitchen assistance'),
    'hf.cast.maryam.well': ('meal preparation', 'seed-store organisation'),
    'hf.cast.yusuf.well': ('building repair', 'household flock care'),
    'hf.cast.tariq.well': ('supervised building preparation', 'supervised building assistance'),
    'hf.cast.idris.well': ('woodland work', 'forest-edge inspection'),
    'hf.cast.samira.well': ('gathering route', 'bounded watch observation'),
    'hf.cast.danyal.well': ('well maintenance', 'grain-store work'),
    'hf.cast.yusuf.warren': ('retired advisory routine', 'well-digging advice'),
    'hf.cast.meryem.warren': ('supervised surveying', 'household work'),
    'hf.cast.tamar.watch': ('communal watch', 'watch equipment preparation'),
    'hf.cast.kian.watch': ('supervised watch running', 'supervised stores assistance'),
}
ALIASES = {
    "The Left Hand": "lefthand", "The Rope": "rope", "Small Works": "repair",
    "Good Hands": "goodhands", "Three Days": "days",
}
# These appearances do not have a live role in this edition.
REFERENCES = {"Stairwell (remembered)", "Stairwell (courier)", "Smoke on the Stairs"}
HOSTS = set("pass murmur stairwell voice goodhands hearsay rope glance repair neighbours commonstead well valley warren watch lefthand days".split())
# The Three Days baseline role addition was recorded separately from the registry.
DAYS = {"hf.cast.hacer.voice", "hf.cast.burak.stairwell", "hf.cast.selin.voice"}


def extract(pattern, section):
    match = re.search(pattern, section, re.S)
    if not match:
        raise ValueError("Missing a required public registry field.")
    return match.group(1).strip()


def read_registry(text):
    entries = {}
    for line in text.splitlines():
        if not line.lstrip().startswith("|"):
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if not cells[0].startswith("`hf.cast."):
            continue
        if len(cells) != 6:
            raise ValueError("Expected six public registry columns.")
        key, name, age, cohort, revision, hosts = cells
        cid = key.strip("`")
        if cid in entries:
            raise ValueError("Duplicate cast row.")
        entries[cid] = (name, age, cohort, revision, hosts)

    biographies = {}
    for section in re.split(r"^### \d+\. ", text, flags=re.M)[1:]:
        cid = extract(r"\*\*Identity:\*\* `(hf\.cast\.[^`]+)`", section)
        if cid in biographies:
            raise ValueError("Duplicate cast biography.")
        biographies[cid] = section
    if set(entries) != set(biographies) or not ASSIGNMENTS.keys() <= entries.keys():
        raise ValueError("Registry, biographies and assigned opening roles disagree.")

    rows = []
    for cid, jobs in ASSIGNMENTS.items():
        name, age, cohort, revision, hosts = entries[cid]
        if not age.isdigit() or not revision.isdigit() or cohort not in {"Coast", "Valley"}:
            raise ValueError("Invalid age, revision or cohort for an assigned role.")
        games = []
        for label in map(str.strip, hosts.split(";")):
            if label in REFERENCES:
                continue
            game = ALIASES.get(label, label.lower())
            if game not in HOSTS or game in games:
                raise ValueError("Unknown or repeated host. Review admission before generation.")
            games.append(game)
        if cid in DAYS and "days" not in games:
            games.append("days")
        # Retain the released role order. It is part of each person's transport contract.
        games.sort(key=lambda game: game != "lefthand")
        section = biographies[cid]
        profile = extract(r"\*\*HF profile:\*\* (.*?) These are", section)
        numbers = {k: float(v) for k, v in re.findall(r"([A-Za-z]+) (\.\d+|0\.\d+)", profile)}
        # Only the opening paragraph is public. Fail closed on a missing boundary.
        intro = extract(r"\*\*Authored life\*\*\s*\n\n(.*?)\n\n", section)
        rows.append(dict(
            castId=cid, name=name, age=int(age), cohort=cohort.lower(), revision=revision, games=games,
            traits={k: numbers.get(k, .5) for k in TRAITS}, values={k: numbers.get(k, .5) for k in VALUES},
            place=extract(r"\*\*Place:\*\* (.*?) \*\*Work:", section),
            work=extract(r"\*\*Work:\*\* (.*?) \*\*Family:", section),
            introduction=intro, assignments=list(jobs),
        ))
    if set(g for row in rows for g in row["games"]) != HOSTS:
        raise ValueError("Assigned cast does not cover the released hosts.")
    return rows, len(entries) - len(rows)


def module(rows):
    return '/** Generated by scripts/cast-artifact.py. Public opening facts only; secrets stay author-side. */\nimport type { PersonAuthoring } from "@adam0white/human-framework";\ntype Traits = PersonAuthoring["state"]["traits"];\ntype ValueId = keyof PersonAuthoring["state"]["values"];\nexport interface CanonicalCast { castId: string; name: string; age: number; cohort: "coast" | "valley"; revision: string; games: string[]; traits: Traits; values: Record<ValueId, number>; place: string; work: string; introduction: string; assignments: string[] }\nexport const CAST_EDITION = "one-cast-1";\nexport const CANONICAL_CAST: readonly CanonicalCast[] = '+json.dumps(rows,ensure_ascii=False,indent=2)+';\nexport function canonicalCast(castId: string): CanonicalCast { const p = CANONICAL_CAST.find(p => p.castId === castId); if (!p) throw new Error("Unknown canonical person."); return structuredClone(p); }\nexport function castForGame(game: string): CanonicalCast[] { return CANONICAL_CAST.filter(p => p.games.includes(game)).map(p => structuredClone(p)); }\n'

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Validate the registry without writing.")
    mode.add_argument("--output", type=Path, help="Write a candidate TypeScript file for review.")
    args = parser.parse_args()
    rows, remaining = read_registry((ROOT / "docs/lab/cast-registry.md").read_text(encoding="utf8"))
    if args.output:
        with args.output.open("x", encoding="utf8") as out:
            out.write(module(rows))
    print(f"{len(rows)} assigned people. {remaining} registry entries outside this edition.")
