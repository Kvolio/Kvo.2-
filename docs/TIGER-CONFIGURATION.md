# TIGER I AUSF. H — CONFIGURATION LOCK

The §9 configuration document. Every modelling decision must be consistent with
this file, and every critic finding must be judged against it. Full reasoning and
sources are in [`HISTORICAL-RESEARCH.md`](HISTORICAL-RESEARCH.md); this document
is the short, citable form plus the dimensional dossier.

---

## 1. What is being modelled

| | |
|---|---|
| **Vehicle** | Panzerkampfwagen VI Tiger Ausf. H (Sd.Kfz. 181) |
| **Manufacturer** | Henschel & Sohn, Kassel |
| **Production period** | May / June 1943 |
| **Fahrgestell-Nr. band** | 250200 – 250380 (**before** 250391) |
| **Campaign** | Operation Zitadelle / Battle of Kursk, 5–17 July 1943 |
| **Unit** | 3. Kompanie, schwere Panzer-Abteilung 503, Belgorod sector, Army Group South |
| **Representative vehicle** | Turmnummer **"313"** — a plausible 3. Kompanie number, not a claim about one documented tank |
| **Primary visual reference** | user-supplied Kursk photographs, `docs/reference/` |
| **Primary dimensional reference** | user-supplied technical diagram, `docs/reference/` |

On paperwork this vehicle was redesignated *Ausf. E* in March 1943, four months
before Zitadelle. The redesignation changed nothing mechanical. The project uses
the name the crews and the factory drawings used.

## 2. Features PRESENT

- **Early drum commander's cupola** — cast drum, **five vision slits**, single
  **flip-up (top-hinged) hatch**, no periscopes, no AA machine-gun ring.
- **TZF 9b binocular gunner's sight**, 2.5×, 25° field — therefore **two sight
  apertures in the mantlet**.
- **Walzenblende** cast mantlet, 100–120 mm, ~200 mm at the trunnion bosses.
- **Turret stowage bin** on the rear wall. Earlier versions of this file said 503's
  Kursk vehicles did not carry it; the reference photographs show it, and the
  pack outranks this file.
- **Two Bosch headlights** on the front of the hull roof (field-commander photograph).
- **Spare track** hung across the nose plate.
- **Rubber-tyred interleaved road wheels**, 8 torsion-bar stations per side,
  24 wheels per side in three ranks.
- **Feifel air cleaners** — two cylinders on the rear plate with trunking forward
  over the engine deck.
- **Turret smoke candle dischargers**, three tubes each side on a common bracket.
- **S-mine dischargers** (Minenabwurfvorrichtung), five around the hull roof.
- **Pistol port** in the turret rear, beside the circular escape hatch.
- **Armoured exhaust guards** on the rear plate.
- **Maybach HL 230 P45** engine; deep-wading capability retained.
- **Kgs 63/725/130 combat track**, 725 mm wide, 130 mm pitch, 96 links per side.
- 25 mm hull and turret roof.
- **Dunkelgelb RAL 7028** base over red-oxide primer with **unit-applied sprayed
  olive-green** soft-edged patches (photograph 231); Balkenkreuz on the hull sides;
  three-digit black numerals outlined in white on the turret sides.

## 3. Features ABSENT — and why

These are the traps. Each is a recognisable Tiger feature that belongs to a
different build state, and adding any of them is an automatic CRITICAL failure.

| Feature | First appears | Why it is absent here |
|---|---|---|
| Cast cupola with seven periscopes and a pivoting hatch | Turm Nr. 392 / Fgst. 250391, July 1943 | Built after this vehicle |
| Monocular TZF 9c sight (one mantlet aperture) | later 1943 | This tank has the binocular 9b |
| Zimmerit anti-magnetic paste | late Aug / Sept 1943 | **No Kursk Tiger wore it** |
| Steel-rimmed resilient road wheels | Jan / Feb 1944 | Rubber tyres here |
| Nahverteidigungswaffe (roof close-defence weapon) | Dec 1943 | Pistol port instead |
| 40 mm hull and turret roof | March 1944 | 25 mm here |
| Loader's roof periscope in a rotating mount | later production | Fixed forward periscope |
| Ambush (dot) camouflage | Aug 1944 | Two-tone sprayed yellow and green here |

**Rule:** no late-war feature may be added because it is recognisable. If it did
not exist in June 1943 it is not on this tank.

## 4. Dimensional dossier

What the model must hit. Verified with `tools/ortho.mjs` against the technical
diagram. Tolerance is ±1% unless stated; anything outside it is a MAJOR finding
and is fixed in the geometry, never with textures or a local scale.

| Quantity | Target | Source | Status |
|---|---|---|---|
| Length, gun forward | 8.45 m | published | locked |
| Length, hull only | 6.316 m | published | locked |
| Width, over side mudguards | 3.705 m | diagram, published | matched |
| Width, over combat tracks | 3.547 m | gauge 2.822 + 0.725 | matched |
| Width, superstructure | 3.12 m | diagram | matched |
| Width, lower hull | 1.92 m | diagram | matched |
| Height, ground to cupola top | 3.00 m | published | locked |
| Height, ground to hull roof | 1.80 m | diagram | matched |
| Height, ground to turret roof | 2.62 m aft, 2.48 m at the mantlet | diagram | matched |
| Ground clearance | 0.47 m | published | locked |
| Track width, combat | 0.725 m | published | locked |
| Track pitch | 0.130 m | Kgs 63/**725/130** | locked |
| Track links per side | 96 | published | locked |
| Track loop length | 12.48 m | 96 × 0.130, cross-check | derived |
| Track ground contact length | 3.61 m | published | locked |
| Turret ring, clear diameter | 1.83 m | published | locked |
| Turret headroom | 1.57 m | published | locked |
| Road wheel diameter | 0.80 m | published | locked |
| Barrel length | 4.930 m (L/56) | published | locked |
| Gun elevation / depression | +16° / −8° | published | locked |
| Combat weight | 57 000 kg | published | locked |
| Fire height (trunnion) | 2.195 m | diagram | matched |
| Trunnion, forward of origin | 1.17 m | diagram | matched |
| Turret ring centre | +0.02 m | diagram | matched |
| Driver's plate, foot | +2.30 m, 0.83 m behind the nose | diagram | matched |
| Road wheel stations | eight, 0.516 m apart, first at +1.935 m | diagram | matched |
| Sprocket centre | y 0.70, z +2.60 m | diagram | matched |
| Idler centre | y 0.60, z −2.32 m | diagram, and 96 links closing | matched |
| Cupola centre | 0.55 m left, z −0.395 m, radius 0.434 m | diagram | matched |
| Mantlet width | 1.56 m | diagram, photographs | matched |

"Diagram" is the user-supplied 1:50 four-view, measured at 200 px/m after
rescaling. Its side elevation is stretched about 2% vertically by the scan; the
front elevation, whose scale agrees with three published figures, wins where the
two differ. `tests/armour-model.test.js` fires rays at the armour data and at the
model and fails if the plates are not on the visible steel.

## 5. Armour geometry

Angles from the **vertical**, the German convention, because that is how the
wartime penetration tables are written. All rolled homogeneous plate, flame-cut,
with stepped and interlocked (Schwalbenschwanz) welded joints — the joints must
be modelled as such, not butted.

| Plate | Thickness | Angle | Note |
|---|---|---|---|
| Hull nose, lower front | 100 mm | 24° | |
| Hull driver's plate | 100 mm | 9° | driver's visor + MG ball mount |
| Hull nose, below the 100 mm plate | 60 mm | 66° | folds back to the floor |
| Hull glacis, upper front | 60 mm | 79° | thin, extreme obliquity |
| Hull side, upper (sponson) | 80 mm | 0° | the real weak spot |
| Hull side, lower | 60 mm | 0° | shielded by wheels and track |
| Hull rear | 80 mm | 9° | undercut: the top overhangs |
| Hull roof / floor | 25 mm | horizontal | |
| Turret front | 100 mm | 0° | |
| Mantlet | 100–120 mm, ~200 mm at bosses | curved | a casting, not a flat plate |
| Turret side / rear | 80 mm | 0° | rear carries escape hatch + pistol port |
| Turret roof | 25 mm | horizontal | |
| Cupola drum wall | 80 mm | 0° | |

Plate thickness must be **visible geometry** at every edge and interface. Paper-thin
faces that only look thick because of a texture are an automatic failure (§29).

## 6. Crew positions

The vehicle frame is right-handed: **+X is the crew's left**, −X the crew's right,
+Y up, +Z forward, origin on the ground. Data and model are both written in it and
nothing is mirrored.

| Station | Side | Note |
|---|---|---|
| Driver | hull front left | visor, KFF 2, steering wheel, Olvar pre-selector |
| Radio operator | hull front right | Fu 5, MG 34 in Kugelblende with KZF 2 |
| Gunner | turret left of gun | TZF 9b, elevation and traverse handwheels |
| Commander | turret left rear | cupola |
| Loader | turret right of gun | ready racks, loader's hatch |

Consequences for the exterior: the **bow MG is on the tank's right**, the **two
sight apertures are left of the gun**, the **coaxial MG port is right of the gun**,
and the **cupola is on the left of the turret roof**.
