"""Test des Bankdienstes ohne echte Bank: Zugriff nur mit Schlüssel, ohne Produkt-ID oder Zugangsdaten verständliche Ablehnung,
Umsätze werden abgebildet (Betrag, Datum, Gegenseite, Zweck) und die PIN taucht in keiner Fehlermeldung auf."""
import datetime
import os
from decimal import Decimal

os.environ["DIENST_SCHLUESSEL"] = "test"
from fastapi.testclient import TestClient  # noqa: E402

import dienst  # noqa: E402

c = TestClient(dienst.app)
H = {"X-Schluessel": "test"}
GUT = {"blz": "12030000", "login": "mk", "pin": "geheim-1234", "url": "https://bank.invalid/fints", "iban": "DE02 1203 0000 0000 2020 51", "von": "2026-01-01", "produkt": "ABC123"}
assert c.get("/health").json()["status"] == "ok"
assert c.post("/umsaetze", json=GUT).status_code == 403, "ohne Schlüssel kein Zugriff"
r = c.post("/umsaetze", json={**GUT, "produkt": ""}, headers=H)
assert r.status_code == 400 and "Produkt-ID" in r.json()["fehler"]
assert c.post("/umsaetze", json={**GUT, "url": "http://bank.invalid"}, headers=H).status_code == 400, "nur https"


class T:
    def __init__(self, **d):
        self.data = d


class Betrag:
    def __init__(self, a):
        self.amount = Decimal(a)


liste = dienst.abbilden([T(entry_date=datetime.date(2026, 1, 4), amount=Betrag("312.50"), applicant_name="Clara Probe", applicant_iban="DE89 3704 0044 0532 0130 00",
                           purpose="Hausgeld  W03\nJanuar", bank_reference="X1"),
                         T(date=datetime.date(2026, 1, 15), amount=Betrag("-215.40"), applicant_name="Stadtwerke", purpose="Abschlag")], "DE02120300000000202051")
assert liste[0] == {"datum": "2026-01-04", "betrag": 312.5, "name": "Clara Probe", "iban": "DE89370400440532013000", "zweck": "Hausgeld W03 Januar", "eigeneIban": "DE02120300000000202051", "extra": "X1"}
assert liste[1]["betrag"] == -215.4 and liste[1]["datum"] == "2026-01-15"


def kaputt(a):
    raise RuntimeError(f"Login fehlgeschlagen für {a.login} mit PIN {a.pin}")


dienst.abrufen = kaputt
r = c.post("/umsaetze", json=GUT, headers=H)
assert r.status_code == 502 and "geheim-1234" not in r.text and "•••" in r.text, r.text
print("Bankdienst: alle Prüfungen bestanden")
