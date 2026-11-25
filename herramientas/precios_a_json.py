"""Convierte los precios de Arcoloria en site/mercado/precios.json.

Uso:  python3 herramientas/precios_a_json.py Precios.xlsx [--pct 20]
      python3 herramientas/precios_a_json.py Calculadora_de_precios_Arcoloria.html [--pct 20]
Con la calculadora (.html) se toman sus datos tal cual; las armaduras de animales conservan
el nivel, el material y la protección que ya estaban en precios.json.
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

def desde_calculadora(ruta, pct):
    html = open(ruta, encoding="utf-8").read()
    m = re.search(r"var D=(\{.*?\});\n", html)
    if not m: raise SystemExit("No encontré los datos (var D=…) dentro de la calculadora.")
    D = json.loads(m.group(1))
    destino = os.path.join(os.path.dirname(__file__), "..", "site", "mercado", "precios.json")
    previo = {}
    try:
        for it in json.load(open(destino, encoding="utf-8"))["items"]:
            if it["g"] == "aa": previo[it["n"]] = it
    except FileNotFoundError: pass
    items = []
    for it in D["items"]:
        it = {k: it[k] for k in ("g", "c", "n", "u", "q", "s", "a", "b", "t")}
        if it["g"] == "aa" and it["n"] in previo:
            it["c"] = previo[it["n"]]["c"]
            if "d" in previo[it["n"]]: it["d"] = previo[it["n"]]["d"]
        items.append(it)
    datos = {"actualizado": datetime.date.today().isoformat(), "pct": pct if pct is not None else D.get("pct", 10),
             "max": D.get("max", 300), "grupos": GRUPOS, "servidores": SERVIDORES, "items": items}
    with open(destino, "w", encoding="utf-8") as f: json.dump(datos, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(items)} precios guardados en site/mercado/precios.json (protección al {datos['pct']} %)")

if __name__ == "__main__":
    args = sys.argv[1:]; pct = None
    if "--pct" in args:
        i = args.index("--pct"); pct = float(args[i + 1]); pct = int(pct) if pct.is_integer() else pct; del args[i:i + 2]
    if len(args) != 1: raise SystemExit(__doc__)
    if args[0].lower().endswith((".html", ".htm")): desde_calculadora(args[0], pct)
    else:
        main(args[0])
        if pct is not None:
            destino = os.path.join(os.path.dirname(__file__), "..", "site", "mercado", "precios.json")
            d = json.load(open(destino, encoding="utf-8")); d["pct"] = pct
            json.dump(d, open(destino, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
            print(f"Protección de terrenos al {pct} %")
