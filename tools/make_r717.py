"""Builds app/data/r717.js: ammonia (R-717) saturation table, plus the comparison with published values.
Run with a Python that has CoolProp 8.2.0:   python tools/make_r717.py
Nothing here is typed from memory: `sat` is computed by CoolProp, `PUB*` are values seen in search results
on 2026-12-31 (URL beside each)."""
import json, math, pathlib
import CoolProp
from CoolProp.CoolProp import PropsSI, get_BibTeXKey

assert CoolProp.__version__ == "8.2.0", CoolProp.__version__
assert get_BibTeXKey("Ammonia", "EOS") == "Gao-JPCRD-2023", "equation of state changed: fix the citation"

PSI = 6894.757293168          # Pa per psi
LBFT3 = 16.01846337396        # kg/m3 per lb/ft3
BTULB = 2326.0                # J/kg per Btu(IT)/lb
ATM = 101325.0 / PSI          # 14.6959 psia, standard sea-level atmosphere
K = lambda tF: (tF + 459.67) / 1.8
F = lambda tK: tK * 1.8 - 459.67
P = lambda tF: PropsSI("P", "T", K(tF), "Q", 0, "Ammonia") / PSI
T = lambda psia: F(PropsSI("T", "P", psia * PSI, "Q", 0, "Ammonia"))
D = lambda tF, q: PropsSI("D", "T", K(tF), "Q", q, "Ammonia") / LBFT3
H0 = PropsSI("H", "T", K(-40), "Q", 0, "Ammonia")   # reference state: hL = 0 at -40 F
H = lambda tF, q: (PropsSI("H", "T", K(tF), "Q", q, "Ammonia") - H0) / BTULB
sig = lambda x, n: 0.0 if abs(x) < 1e-9 else float(f"{x:.{n}g}")

sat = [dict(tF=t, psia=sig(P(t), 7), rhoL=round(D(t, 0), 4), rhoV=sig(D(t, 1), 6),
            hL=round(H(t, 0), 3) + 0.0, hV=round(H(t, 1), 3)) for t in range(-60, 201)]

# interpolation error, ln(p) against 1/T(abs), worst at any tenth of a degree
worst = 0
for a, b in zip(sat, sat[1:]):
    for i in range(1, 10):
        t = a["tF"] + i / 10
        x = (math.log(P(t)) - math.log(a["psia"])) / (math.log(b["psia"]) - math.log(a["psia"]))
        ra, rb = 1 / (a["tF"] + 459.67), 1 / (b["tF"] + 459.67)
        worst = max(worst, abs(1 / (ra + x * (rb - ra)) - 459.67 - t))
assert worst < 0.001, worst

# ---------- published values ----------
NIST = "https://www.nist.gov/pml/sensor-science/fluid-metrology/database-thermophysical-properties-gases-used-semiconductor-1"
MC = "https://ised-isde.canada.ca/site/measurement-canada/en/vapour-pressure-curves-various-high-vapour-pressure-products"
C142 = "https://www.govinfo.gov/content/pkg/GOVPUB-C13-477effb940f2accaffa92b2a30d5fb7b/pdf/GOVPUB-C13-477effb940f2accaffa92b2a30d5fb7b.pdf"
LIB = "https://eng.libretexts.org/Bookshelves/Mechanical_Engineering/Introduction_to_Engineering_Thermodynamics_(Yan)/07:_Appendices/7.02:_Appendix_B_-_Thermodynamic_Properties_of_Ammonia"
ETB = "https://www.engineeringtoolbox.com/ammonia-pressure-temperature-d_361.html"
HILL = "https://www.hillbrothers.com/wp-content/uploads/2020/12/AnhydrousAmmonia-RefrigerationGrade-PS-12-16-2020.pdf"
C = lambda c: c * 1.8 + 32
UNIT = {"psia": lambda p: p, "psig": lambda p: p - ATM, "kPa abs": lambda p: p * PSI / 1e3, "MPa abs": lambda p: p * PSI / 1e6}
TOABS = {"psia": lambda v: v, "psig": lambda v: v + ATM, "kPa abs": lambda v: v * 1e3 / PSI, "MPa abs": lambda v: v * 1e6 / PSI}

pub = []   # (tF, temperature as printed, published, unit, decimals printed, source key, url)
for k, v in {240: .1022, 250: .1649, 260: .2553, 270: .3811, 280: .5509, 290: .7744, 300: 1.0617, 310: 1.4240,
             320: 1.8728, 330: 2.4205, 340: 3.0802, 350: 3.8660, 360: 4.7929}.items():
    pub.append((F(k), f"{k} K", v, "MPa abs", 4, "nist-semi", NIST))
pub.append((F(239.82), "239.82 K (normal boiling point, 0 psig)", 101.325, "kPa abs", 3, "nist-semi", NIST))
for c, v in {-10: 290.8, -5: 354.9, 0: 429.5, 5: 515.9, 10: 615.2, 15: 728.6, 20: 857.5, 25: 1003.1, 30: 1166.9,
             35: 1350.3, 40: 1554.8}.items():
    pub.append((C(c), f"{c} °C", v, "kPa abs", 1, "meas-canada", MC))
for f, v in {5: 34.27, 86: 169.2}.items():
    pub.append((f, f"{f} °F", v, "psia", 2 if f == 5 else 1, "nbs142", C142))
for c, v in {-50: .04084, -45: .05449, -40: .07169, -35: .09310, -30: .11943}.items():
    pub.append((C(c), f"{c} °C", v, "MPa abs", 5, "libretexts", LIB))
for f, v in {-60: 5.6, -50: 7.7, 0: 30.4, 10: 38.5, 20: 48.2, 117: 274.1}.items():
    pub.append((f, f"{f} °F", v, "psia", 1, "etb", ETB))
for f, v in {30: 45, 60: 93, 90: 166, 120: 272}.items():
    pub.append((f, f"{f} °F", v, "psig", 0, "hill", HILL))

checks = []
for tF, asp, v, u, dec, key, url in sorted(pub, key=lambda r: r[0]):
    ours = UNIT[u](P(tF)); absv = TOABS[u](v)
    checks.append(dict(tF=round(tF, 3), published=v, unit=u, ours=round(ours, dec + 1), diff=round(ours - v, dec + 1) + 0.0,
                       diffPct=round((P(tF) / absv - 1) * 100, 3), diffF=round(tF - T(absv), 3),   # diffF: pressure mismatch as degrees F
                       publishedTemp=asp, source=key, url=url))

# density and enthalpy spot checks (same publications)
other = []
def add(tF, what, v, u, ours, key, url):
    other.append(dict(tF=tF, property=what, published=v, unit=u, ours=float(f"{ours:.5g}"), diff=float(f"{ours - v:.3g}"),
                      diffPct=round((ours / v - 1) * 100, 3), source=key, url=url))
add(5, "vapour specific volume", 8.150, "ft3/lb", 1 / D(5, 1), "nbs142", C142)
add(5, "vapour enthalpy", 613.3, "Btu/lb", H(5, 1), "nbs142", C142)
add(86, "liquid enthalpy", 138.9, "Btu/lb", H(86, 0), "nbs142", C142)
for c, vl, vg in [(-50, .001424, 2.627750), (-45, .001436, 2.007080), (-40, .001449, 1.553280), (-35, .001462, 1.216780), (-30, .001475, .963963)]:
    add(C(c), "liquid specific volume", vl, "m3/kg", 1 / (D(C(c), 0) * LBFT3), "libretexts", LIB)
    add(C(c), "vapour specific volume", vg, "m3/kg", 1 / (D(C(c), 1) * LBFT3), "libretexts", LIB)

SEEN = "Values seen 2026-12-31 in a web-search extract of this page; the page itself could not be opened from the build computer."
data = dict(
    id="r717", name="R-717 (ammonia) saturation",
    units=dict(tF="°F", psia="psi absolute", rhoL="lb/ft3", rhoV="lb/ft3", hL="Btu/lb", hV="Btu/lb"),
    referenceState="Enthalpy of saturated liquid = 0 Btu/lb at -40 °F. Only compare enthalpies with a table that uses the same zero.",
    interpolation="Straight line on ln(psia) against 1/(°F + 459.67). Worst error against the equation itself: "
                  f"{worst:.5f} °F. Do not use outside -60 to 200 °F.",
    sources={
        "gao2023": dict(title="K. Gao, J. Wu, I. H. Bell, A. H. Harvey, E. W. Lemmon, \"A Reference Equation of State with an Associating Term for the Thermodynamic Properties of Ammonia\", J. Phys. Chem. Ref. Data 52, 013102",
                        publisher="AIP Publishing / NIST", edition="2023", url="https://doi.org/10.1063/5.0128269",
                        how="This is the equation the table is computed from. Identified from CoolProp's own fluid file and its bibliography; authors, DOI and valid range (195.49 K to 725 K) confirmed in the NIST publication listing. The paper itself was not opened."),
        "coolprop": dict(title="CoolProp", publisher="CoolProp project (open source)", edition="8.2.0", url="http://www.coolprop.org",
                         how="Software that solved the equation above, 1 °F steps, by tools/make_r717.py."),
        "nist-semi": dict(title="Index of Semiconductor Process Gases - Ammonia (vapour pressure column, normal boiling point)", publisher="NIST", edition="web page", url=NIST, how=SEEN),
        "meas-canada": dict(title="Vapour pressure curves for various high vapour pressure products - anhydrous ammonia (from Haar and Gallagher, J. Phys. Chem. Ref. Data 7(3), 1978)", publisher="Measurement Canada", edition="web page", url=MC, how=SEEN),
        "nbs142": dict(title="Circular 142, Tables of Thermodynamic Properties of Ammonia (worked example text)", publisher="U.S. Bureau of Standards", edition="1st, 1923", url=C142,
                       how=SEEN + " The scan text reads \"50\" where the degree sign was misread; the pressure beside it only fits 5 °F, so it is used as 5 °F."),
        "libretexts": dict(title="C. Yan, Introduction to Engineering Thermodynamics, Appendix B", publisher="Engineering LibreTexts", edition="web page", url=LIB, how=SEEN + " The page extract does not say where its numbers come from, so it may not be independent."),
        "etb": dict(title="Ammonia - Vapour Pressure at Gas-Liquid Equilibrium", publisher="Engineering ToolBox", edition="web page", url=ETB, how=SEEN),
        "hill": dict(title="Anhydrous Ammonia, Refrigeration Grade - product specification", publisher="Hill Brothers Chemical (supplier)", edition="2020-12-16", url=HILL, how=SEEN + " Printed to the whole psi."),
    },
    gaps=[
        "The ASHRAE Handbook and IIAR Ammonia Data Book tables could not be opened, so this table has not been compared with either one.",
        "The published values were read from web-search extracts, not from the original pages. Re-read them on the pages before relying on the comparison as proof.",
        "Below -28 °F (vacuum) the only published checks are Engineering LibreTexts, whose data source is not stated, and two rounded Engineering ToolBox values.",
        "Above 188 °F there is no published check in this table.",
        "NIST's page prints 0.338 MPa at 220 K and 0.604 MPa at 230 K. Both look like misplaced decimal points, so they were left out rather than corrected.",
        "The stated uncertainty of the equation for vapour pressure was not found, so none is given.",
    ],
    confirm=[
        "Compare with the plant's own ammonia P-T chart, the IIAR Ammonia Data Book or the ASHRAE Handbook before using this for charging, relief or design work.",
        "Pressures are absolute. A gauge reads against local air pressure, which is lower than sea level across Alberta. Set the site elevation before converting psig, above all near 0 psig and in vacuum.",
        "Values are for pure ammonia. Water or air in the system changes the real pressure for a given temperature.",
        "Relief valve settings and design pressures come from CSA B52, ASME B31.5 and the job spec, not from this table.",
    ],
    checks=checks, otherChecks=other, tables=[], sat=sat)

def js(v):  # one record per line, readable
    out = ["// Generated by tools/make_r717.py. Do not edit by hand.", "export default {"]
    for k, x in v.items():
        if isinstance(x, list) and x:
            out.append(f"{k}: [\n" + ",\n".join("  " + json.dumps(i, ensure_ascii=False) for i in x) + "\n],")
        else:
            out.append(f"{k}: {json.dumps(x, ensure_ascii=False)},")
    return "\n".join(out) + "\n};\n"

pathlib.Path(__file__).resolve().parent.parent.joinpath("app/data/r717.js").write_text(js(data), encoding="utf-8")
print("rows", len(sat), "| checks", len(checks), "| interpolation error F", worst)
for c in checks: print(c["tF"], c["published"], c["unit"], c["ours"], c["diff"], f'{c["diffPct"]}%', f'{c["diffF"]}F', c["source"])
for c in other: print(c["tF"], c["property"], c["published"], c["ours"], f'{c["diffPct"]}%', c["source"])
