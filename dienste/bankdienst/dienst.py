"""Bankdienst: Kontoumsätze per FinTS 3.0 (PIN/TAN) direkt von der Bank holen.

Hilfsdienst – nur aus Casalo erreichbar, kein Port nach außen, merkt sich nichts. PIN, Bankdaten, die gemerkten Daten des
Zugangs („client“, damit die Bank nicht jedes Mal eine TAN will) und – während einer TAN-Freigabe – der Dialogzustand kommen
mit jeder Anfrage und gehen verschlüsselt zurück in Casalo. Ohne registrierte Produkt-ID der Deutschen Kreditwirtschaft
lehnen die Banken FinTS ab; die ID trägt die Verwaltung in Casalo ein.

Ablauf: /umsaetze → entweder die Umsätze, oder „tan“ mit Hinweis (z. B. „Bitte in der App freigeben“) und „zustand“.
Nach der Freigabe dieselbe Anfrage mit „zustand“ (und bei chipTAN/smsTAN der „tan“) – dann kommen die Umsätze.
"""
import base64
import datetime
import json
import os
import re
from decimal import Decimal

from fastapi import FastAPI, Header
from fastapi.responses import JSONResponse
from pydantic import BaseModel

SCHLUESSEL = os.environ.get("DIENST_SCHLUESSEL", "")
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


class Abruf(BaseModel):
    blz: str
    login: str
    pin: str
    url: str
    iban: str
    von: str                 # JJJJ-MM-TT
    bis: str = ""
    produkt: str             # FinTS-Produkt-ID (Registrierung bei der Deutschen Kreditwirtschaft)
    client: str = ""         # gemerkte Daten des Zugangs (Base64), von Casalo verschlüsselt aufbewahrt
    zustand: str = ""        # Dialogzustand während einer TAN-Freigabe (Base64-JSON)
    tan: str = ""            # nur bei TAN-Verfahren mit Eingabe; bei Freigabe in der App leer


def iban_rein(t: str) -> str:
    return re.sub(r"\s", "", t or "").upper()


def b64(b: bytes) -> str:
    return base64.b64encode(b).decode()


def abbilden(res, eigene: str) -> list[dict]:
    aus = []
    for t in res or []:
        d = t.data
        amount = d.get("amount")
        wert = Decimal(str(amount.amount if hasattr(amount, "amount") else amount))
        tag = d.get("entry_date") or d.get("date")
        aus.append({"datum": tag.isoformat() if tag else "", "betrag": float(round(wert, 2)), "name": d.get("applicant_name") or "",
                    "iban": iban_rein(d.get("applicant_iban") or ""), "zweck": re.sub(r"\s+", " ", d.get("purpose") or "").strip(),
                    "eigeneIban": eigene, "extra": d.get("bank_reference") or d.get("customer_reference") or ""})
    return aus


def abrufen(a: Abruf) -> dict:
    from fints.client import FinTS3PinTanClient, NeedRetryResponse, NeedTANResponse   # erst hier: die Tests laufen ohne Bank

    von = datetime.date.fromisoformat(a.von)
    bis = datetime.date.fromisoformat(a.bis) if a.bis else datetime.date.today()
    iban = iban_rein(a.iban)

    def neuer_client(daten: bytes | None = None):
        return FinTS3PinTanClient(a.blz, a.login, a.pin, a.url, product_id=a.produkt, from_data=daten)

    def tan_frage(antwort, client) -> dict:
        dialog = client.pause_dialog()
        zustand = {"client": b64(client.deconstruct(including_private=True)), "dialog": b64(dialog), "antwort": b64(antwort.get_data())}
        bild = None
        if getattr(antwort, "challenge_matrix", None):
            bild = "data:" + antwort.challenge_matrix[0] + ";base64," + b64(antwort.challenge_matrix[1])
        return {"tan": {"hinweis": antwort.challenge or "Bitte den Abruf in Ihrer TAN-App freigeben.", "app": bool(getattr(antwort, "decoupled", False)), "bild": bild},
                "zustand": b64(json.dumps(zustand).encode())}

    def umsaetze(client):
        konto = next((k for k in client.get_sepa_accounts() if iban_rein(k.iban) == iban), None)
        if konto is None:
            raise ValueError("Das Konto wurde unter diesem Zugang nicht gefunden – bitte die IBAN prüfen.")
        return client.get_transactions(konto, von, bis)

    def fertig(res, client) -> dict:
        return {"umsaetze": abbilden(res, iban), "client": b64(client.deconstruct(including_private=True))}

    if a.zustand:
        z = json.loads(base64.b64decode(a.zustand))
        client = neuer_client(base64.b64decode(z["client"]))
        antwort = NeedRetryResponse.from_data(base64.b64decode(z["antwort"]))
        with client.resume_dialog(base64.b64decode(z["dialog"])):
            erg = client.send_tan(antwort, a.tan or "")
            if isinstance(erg, NeedTANResponse):
                return tan_frage(erg, client)
            if not isinstance(erg, list):
                erg = umsaetze(client)
                if isinstance(erg, NeedTANResponse):
                    return tan_frage(erg, client)
            return fertig(erg, client)

    client = neuer_client(base64.b64decode(a.client) if a.client else None)
    if not client.get_current_tan_mechanism():
        client.fetch_tan_mechanisms()
        mechanismen = list(client.get_tan_mechanisms().items())
        if mechanismen:
            client.set_tan_mechanism(mechanismen[0][0])
    with client:
        if client.init_tan_response:
            return tan_frage(client.init_tan_response, client)
        erg = umsaetze(client)
        if isinstance(erg, NeedTANResponse):
            return tan_frage(erg, client)
        return fertig(erg, client)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/umsaetze")
def umsaetze_holen(a: Abruf, x_schluessel: str = Header(default="")):
    if not SCHLUESSEL or x_schluessel != SCHLUESSEL:
        return JSONResponse({"fehler": "Kein Zugriff"}, 403)
    if not a.produkt.strip():
        return JSONResponse({"fehler": "Die FinTS-Produkt-ID fehlt (Verwaltung → Hausverwaltung → Bank). Sie wird kostenlos bei der Deutschen Kreditwirtschaft registriert."}, 400)
    if not (a.blz and a.login and a.pin and a.url.startswith("https://")):
        return JSONResponse({"fehler": "Für FinTS fehlen Bankleitzahl, Anmeldename, PIN oder die https-Adresse der Bank."}, 400)
    try:
        return abrufen(a)
    except ValueError as e:
        return JSONResponse({"fehler": str(e)}, 400)
    except Exception as e:   # noqa: BLE001 – Fehler der Bank verständlich zurückgeben, nie die PIN
        text = str(e).replace(a.pin, "•••") if a.pin else str(e)
        return JSONResponse({"fehler": f"Die Bank hat den Abruf abgelehnt: {text[:300]}"}, 502)
