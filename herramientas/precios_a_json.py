"""Convierte el Excel de precios de Arcoloria en site/mercado/precios.json.

Uso:  python3 herramientas/precios_a_json.py Precios.xlsx
Hojas que lee: «Minecraft (base)», «World Utilities», «Crops & Farms (Nubelia)»,
«Animal Armor (Solune)» y «Land Claims» (porcentaje y tamaño máximo).
"""
import json, re, sys, datetime, os
import openpyxl

GRUPOS = {"base": "Minecraft", "wu": "World Utilities", "cf": "Crops & Farms", "aa": "Animal Armor"}
SERVIDORES = {"nubelia": ["base", "wu", "cf"], "solune": ["base", "wu", "aa"]}
HOJAS = [("base", "Minecraft (base)"), ("wu", "World Utilities"), ("cf", "Crops & Farms (Nubelia)")]
NIVEL = {"Básica": "Nivel básico", "Intermedia": "Nivel intermedio", "Avanzada": "Nivel avanzado"}

def unidad(u):
    u = (u or "c/u").strip()
    m = re.fullmatch(r"por (\d+) stacks", u)
    if m: return int(m.group(1)) * 64, 1
    if u == "por stack": return 64, 1
    m = re.fullmatch(r"por (\d+)", u)
    if m: return int(m.group(1)), 0
    return 1, 0

def num(v):
    if isinstance(v, (int, float)): return int(v) if float(v).is_integer() else float(v)
    raise ValueError(f"Precio no válido: {v!r}")

def hoja(wb, nombre):
    for ws in wb.worksheets:
        if ws.title.strip().lower() == nombre.lower(): return ws
    raise SystemExit(f"Falta la hoja «{nombre}» en el Excel.")

def main(ruta):
    wb = openpyxl.load_workbook(ruta, data_only=True)
    items = []
    for g, nombre in HOJAS:
        for r in hoja(wb, nombre).iter_rows(min_row=2, values_only=True):
            if not r or not r[1]: continue
            q, s = unidad(r[2])
            items.append({"g": g, "c": str(r[0]).strip(), "n": str(r[1]).strip(), "u": (r[2] or "c/u").strip(),
                          "q": q, "s": s, "a": num(r[3]), "b": num(r[4]), "t": str(r[5]).strip() if r[5] else ""})
    for r in hoja(wb, "Animal Armor (Solune)").iter_rows(min_row=2, values_only=True):
        if not r or not r[0]: continue
        animal, nivel = str(r[0]).strip(), str(r[1] or "").strip()
        cat = NIVEL.get(nivel, "Armaduras de animales")
        det = {"poder": str(r[6] or "").strip(), "material": str(r[7] or "").strip(), "proteccion": r[8] if r[8] is not None else ""}
        items.append({"g": "aa", "c": cat, "n": f"Set de {animal.lower()} (4 piezas)", "u": "set", "q": 1, "s": 0,
                      "a": num(r[2]), "b": num(r[3]), "t": det["poder"], "d": det})
        items.append({"g": "aa", "c": cat, "n": f"Pieza suelta de {animal.lower()}", "u": "c/u", "q": 1, "s": 0,
                      "a": num(r[4]), "b": num(r[5]), "t": det["poder"], "d": det})
    lc = hoja(wb, "Land Claims")
    pct = 10
    for r in lc.iter_rows(values_only=True):
        if r and isinstance(r[0], str) and r[0].lower().startswith("porcentaje") and isinstance(r[1], (int, float)): pct = r[1]
    datos = {"actualizado": datetime.date.today().isoformat(), "pct": pct, "max": 300,
             "grupos": GRUPOS, "servidores": SERVIDORES, "items": items}
    destino = os.path.join(os.path.dirname(__file__), "..", "site", "mercado", "precios.json")
    with open(destino, "w", encoding="utf-8") as f: json.dump(datos, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(items)} precios guardados en site/mercado/precios.json (protección al {pct} %)")

if __name__ == "__main__":
    if len(sys.argv) != 2: raise SystemExit(__doc__)
    main(sys.argv[1])
