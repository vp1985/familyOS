import type { DishCategory } from "@/lib/dish-categories";
import { dishKey } from "@/lib/dish-input";

/**
 * Vorschläge für den Anfang, alle für 4 Portionen. Übernommene Rezepte gehören danach der Familie.
 * Schritte nennen keine Zutatenmengen, weil die Zutaten umgerechnet werden, die Schritte aber nicht.
 */
type StarterRecipe = { name: string; minutes: number; categories: DishCategory[]; ingredients: string; steps: string; thermomixSteps?: string; airfryerSteps?: string };

export const STARTER_SERVINGS = 4;

const recipes: StarterRecipe[] = [
  {
    name: "Spaghetti Bolognese", minutes: 45, categories: ["pasta", "meat"],
    ingredients: "500 g Spaghetti\n500 g Rinderhack\n1 Zwiebel\n1 Knoblauchzehe\n2 Möhren\n2 EL Tomatenmark\n800 g gehackte Tomaten\n2 EL Olivenöl\n1 TL Oregano\n80 g Parmesan",
    steps: "Zwiebel, Knoblauch und Möhren fein würfeln.\nHack im heißen Öl krümelig anbraten, bis es braun ist.\nGemüse und Tomatenmark dazugeben und 3 Minuten mitbraten.\nTomaten und Oregano zugeben, salzen, pfeffern und 25 Minuten leise köcheln.\nSpaghetti nach Packung kochen und mit Soße und Parmesan servieren.",
    thermomixSteps: "Parmesan in Stücken 10 Sek./Stufe 10 reiben und umfüllen.\nZwiebel, Knoblauch und Möhren in Stücken 5 Sek./Stufe 5 zerkleinern, nach unten schieben.\nÖl und Tomatenmark zugeben, 3 Min./120 °C/Stufe 1 dünsten.\nHack in Stücken zugeben, 6 Min./120 °C/Linkslauf/Stufe 1 garen, danach mit dem Spatel auflockern.\nTomaten, Oregano, Salz und Pfeffer zugeben. Garkörbchen statt Messbecher aufsetzen und 20 Min./100 °C/Linkslauf/Stufe 1 kochen.\nSpaghetti auf dem Herd kochen und mit Soße und Parmesan servieren.",
  },
  {
    name: "Nudeln mit Tomatensoße", minutes: 25, categories: ["pasta", "meatless"],
    ingredients: "500 g Nudeln\n1 Zwiebel\n1 Knoblauchzehe\n2 EL Olivenöl\n800 g gehackte Tomaten\n1 EL Tomatenmark\n1 TL Zucker\n1 TL Basilikum\n80 g Parmesan",
    steps: "Zwiebel und Knoblauch fein würfeln und im Öl glasig dünsten.\nTomatenmark kurz mitrösten.\nTomaten, Zucker und Basilikum zugeben, salzen und 15 Minuten köcheln.\nNudeln nach Packung kochen.\nSoße nach Wunsch pürieren und mit Parmesan servieren.",
    thermomixSteps: "Zwiebel und Knoblauch 5 Sek./Stufe 5 zerkleinern, nach unten schieben.\nÖl zugeben und 3 Min./120 °C/Stufe 1 dünsten.\nTomaten, Tomatenmark, Zucker, Basilikum und Salz zugeben, 15 Min./100 °C/Stufe 1 kochen.\nFür eine glatte Soße langsam ansteigend 20 Sek./Stufe 5–8 pürieren.\nNudeln auf dem Herd kochen und mit Parmesan servieren.",
  },
  {
    name: "Spaghetti Carbonara", minutes: 20, categories: ["pasta", "meat"],
    ingredients: "500 g Spaghetti\n150 g Speckwürfel\n4 Eier\n100 g Parmesan\n1 Prise Pfeffer",
    steps: "Spaghetti in Salzwasser kochen und eine Tasse Kochwasser aufheben.\nSpeck ohne Fett knusprig braten.\nEier mit geriebenem Parmesan und Pfeffer verrühren.\nPfanne vom Herd nehmen und die heißen Nudeln unter den Speck mischen.\nEimischung schnell unterrühren, mit etwas Kochwasser cremig rühren und sofort servieren.",
  },
  {
    name: "Lasagne", minutes: 80, categories: ["pasta", "oven", "meat"],
    ingredients: "500 g Rinderhack\n1 Zwiebel\n2 Möhren\n2 EL Tomatenmark\n800 g gehackte Tomaten\n12 Lasagneplatten\n50 g Butter\n50 g Mehl\n600 ml Milch\n200 g geriebener Käse\n1 Prise Muskat",
    steps: "Zwiebel und Möhren würfeln, mit dem Hack anbraten und Tomatenmark zugeben.\nTomaten zugeben, würzen und 15 Minuten köcheln.\nButter schmelzen, Mehl einrühren, Milch nach und nach zugeben und unter Rühren aufkochen. Mit Salz und Muskat würzen.\nFleischsoße, Platten und helle Soße abwechselnd in eine Form schichten, mit heller Soße und Käse abschließen.\nBei 180 °C Ober-/Unterhitze etwa 40 Minuten backen und 10 Minuten ruhen lassen.",
    thermomixSteps: "Zwiebel und Möhren 5 Sek./Stufe 5 zerkleinern. Hack auf dem Herd anbraten, Gemüse, Tomatenmark und Tomaten zugeben und 15 Minuten köcheln.\nMixtopf spülen. Butter, Mehl, Milch, Salz und Muskat hineingeben und 8 Min./90 °C/Stufe 4 zur hellen Soße kochen.\nFleischsoße, Platten und helle Soße abwechselnd schichten, mit heller Soße und Käse abschließen.\nIm Ofen bei 180 °C Ober-/Unterhitze etwa 40 Minuten backen und 10 Minuten ruhen lassen.",
  },
  {
    name: "Nudelauflauf mit Schinken", minutes: 50, categories: ["pasta", "oven", "meat"],
    ingredients: "400 g Nudeln\n200 g Kochschinken\n200 g Erbsen\n200 ml Sahne\n200 ml Milch\n3 Eier\n200 g geriebener Käse",
    steps: "Nudeln knapp bissfest kochen und abgießen.\nSchinken würfeln und mit Nudeln und Erbsen in eine Auflaufform geben.\nSahne, Milch und Eier verquirlen, mit Salz und Pfeffer würzen und darübergießen.\nKäse darüberstreuen.\nBei 180 °C Ober-/Unterhitze etwa 30 Minuten goldbraun backen.",
  },
  {
    name: "Gemüselasagne", minutes: 75, categories: ["pasta", "oven", "meatless"],
    ingredients: "2 Zucchini\n2 Paprika\n1 Zwiebel\n800 g gehackte Tomaten\n2 EL Olivenöl\n12 Lasagneplatten\n400 g Ricotta\n200 g geriebener Käse\n1 TL Oregano",
    steps: "Gemüse würfeln und im Öl 8 Minuten anbraten.\nTomaten und Oregano zugeben, würzen und 10 Minuten köcheln.\nRicotta mit Salz und Pfeffer glatt rühren.\nGemüsesoße, Platten und Ricotta abwechselnd schichten, mit Soße und Käse abschließen.\nBei 180 °C Ober-/Unterhitze etwa 40 Minuten backen.",
  },
  {
    name: "Kartoffelsuppe mit Würstchen", minutes: 40, categories: ["soup", "meat"],
    ingredients: "1 kg mehligkochende Kartoffeln\n2 Möhren\n1 Stange Lauch\n1 Zwiebel\n1 EL Butter\n1 l Gemüsebrühe\n100 ml Sahne\n4 Wiener Würstchen\n1 Prise Muskat",
    steps: "Kartoffeln und Möhren schälen und würfeln, Lauch in Ringe schneiden, Zwiebel würfeln.\nZwiebel und Lauch in der Butter andünsten.\nKartoffeln, Möhren und Brühe zugeben und 20 Minuten kochen.\nSuppe grob oder fein pürieren, Sahne einrühren und mit Salz und Muskat würzen.\nWürstchen in Scheiben schneiden und in der Suppe erwärmen.",
    thermomixSteps: "Zwiebel und Lauch in Stücken 5 Sek./Stufe 5 zerkleinern, nach unten schieben.\nButter zugeben und 3 Min./120 °C/Stufe 1 dünsten.\nKartoffeln und Möhren in Stücken zugeben und 5 Sek./Stufe 5 zerkleinern.\nBrühe zugeben, Höchstmarke beachten und 20 Min./100 °C/Stufe 1 kochen.\nSahne, Salz und Muskat zugeben. Messbecher einsetzen und langsam ansteigend 20 Sek./Stufe 4–7 pürieren.\nWürstchen in Scheiben zugeben und 3 Min./90 °C/Linkslauf/Stufe 1 erwärmen.",
  },
  {
    name: "Kürbissuppe", minutes: 35, categories: ["soup", "meatless"],
    ingredients: "1 kg Hokkaidokürbis\n1 Zwiebel\n1 Stück Ingwer\n1 EL Butter\n700 ml Gemüsebrühe\n200 ml Kokosmilch\n1 TL Currypulver",
    steps: "Kürbis waschen, entkernen und würfeln. Zwiebel und Ingwer würfeln.\nZwiebel, Ingwer und Curry in der Butter andünsten.\nKürbis und Brühe zugeben und 20 Minuten weich kochen.\nKokosmilch zugeben, fein pürieren und mit Salz abschmecken.",
    thermomixSteps: "Zwiebel und Ingwer 5 Sek./Stufe 5 zerkleinern, nach unten schieben.\nButter und Curry zugeben und 3 Min./120 °C/Stufe 1 dünsten.\nKürbis in Stücken zugeben und 6 Sek./Stufe 5 zerkleinern.\nBrühe zugeben, Höchstmarke beachten und 18 Min./100 °C/Stufe 1 kochen.\nKokosmilch und Salz zugeben. Messbecher einsetzen und langsam ansteigend 40 Sek./Stufe 5–9 pürieren.",
  },
  {
    name: "Tomatensuppe", minutes: 30, categories: ["soup", "meatless"],
    ingredients: "1 Zwiebel\n1 Knoblauchzehe\n2 EL Olivenöl\n800 g gehackte Tomaten\n400 ml Gemüsebrühe\n1 TL Zucker\n100 ml Sahne\n1 TL Basilikum",
    steps: "Zwiebel und Knoblauch würfeln und im Öl glasig dünsten.\nTomaten, Brühe, Zucker und Basilikum zugeben und 15 Minuten kochen.\nFein pürieren, Sahne einrühren und abschmecken.",
    thermomixSteps: "Zwiebel und Knoblauch 5 Sek./Stufe 5 zerkleinern, nach unten schieben.\nÖl zugeben und 3 Min./120 °C/Stufe 1 dünsten.\nTomaten, Brühe, Zucker, Basilikum und Salz zugeben, 15 Min./100 °C/Stufe 1 kochen.\nSahne zugeben. Messbecher einsetzen und langsam ansteigend 30 Sek./Stufe 5–9 pürieren.",
  },
  {
    name: "Linseneintopf", minutes: 50, categories: ["soup", "meat"],
    ingredients: "300 g Tellerlinsen\n3 Kartoffeln\n2 Möhren\n1 Stange Lauch\n1 Zwiebel\n1 EL Öl\n1,2 l Gemüsebrühe\n4 Wiener Würstchen\n2 EL Essig",
    steps: "Linsen abspülen. Gemüse würfeln.\nZwiebel und Lauch im Öl andünsten.\nLinsen und Brühe zugeben und 20 Minuten kochen.\nKartoffeln und Möhren zugeben und weitere 20 Minuten kochen, bis alles weich ist.\nWürstchen in Scheiben darin erwärmen und mit Essig, Salz und Pfeffer abschmecken.",
  },
  {
    name: "Chili con Carne", minutes: 45, categories: ["soup", "meat"],
    ingredients: "500 g Rinderhack\n1 Zwiebel\n1 Knoblauchzehe\n1 Paprika\n2 EL Öl\n2 EL Tomatenmark\n800 g gehackte Tomaten\n1 Dose Kidneybohnen\n1 Dose Mais\n1 TL Kreuzkümmel\n1 TL Paprikapulver",
    steps: "Zwiebel, Knoblauch und Paprika würfeln.\nHack im heißen Öl krümelig braten, Gemüse und Tomatenmark kurz mitbraten.\nTomaten und Gewürze zugeben und 20 Minuten köcheln.\nBohnen und Mais abgießen, zugeben und 5 Minuten erwärmen.\nMit Salz und etwas Chili abschmecken.",
    thermomixSteps: "Zwiebel und Knoblauch 5 Sek./Stufe 5 zerkleinern, nach unten schieben.\nÖl und Tomatenmark zugeben und 3 Min./120 °C/Stufe 1 dünsten.\nHack in Stücken zugeben, 6 Min./120 °C/Linkslauf/Stufe 1 garen und auflockern.\nPaprika in Würfeln, Tomaten, Gewürze und Salz zugeben. Höchstmarke beachten und 15 Min./100 °C/Linkslauf/Stufe 1 kochen.\nAbgegossene Bohnen und Mais zugeben und 5 Min./100 °C/Linkslauf/Stufe 1 erwärmen.",
  },
  {
    name: "Pfannkuchen", minutes: 30, categories: ["meatless", "sweet"],
    ingredients: "300 g Mehl\n600 ml Milch\n4 Eier\n1 Prise Salz\n3 EL Öl",
    steps: "Mehl, Salz und Milch glatt rühren, dann die Eier unterrühren.\nTeig 10 Minuten ruhen lassen.\nWenig Öl in der Pfanne erhitzen und dünne Pfannkuchen von beiden Seiten goldbraun backen.\nSüß oder herzhaft füllen.",
    thermomixSteps: "Milch, Eier, Mehl und Salz in den Mixtopf geben und 20 Sek./Stufe 4 verrühren.\nTeig 10 Minuten ruhen lassen.\nIn der Pfanne in wenig Öl von beiden Seiten goldbraun backen.",
  },
  {
    name: "Kaiserschmarrn", minutes: 30, categories: ["meatless", "sweet"],
    ingredients: "4 Eier\n200 g Mehl\n300 ml Milch\n2 EL Zucker\n1 Prise Salz\n40 g Butter\n400 g Apfelmus",
    steps: "Eier trennen und das Eiweiß mit Salz steif schlagen.\nEigelb, Zucker, Mehl und Milch glatt rühren und den Eischnee unterheben.\nDie Hälfte der Butter in einer großen Pfanne schmelzen, Teig hineingeben und bei mittlerer Hitze stocken lassen.\nWenden, in Stücke reißen und mit der restlichen Butter goldbraun braten.\nMit Puderzucker und Apfelmus servieren.",
  },
  {
    name: "Milchreis", minutes: 45, categories: ["meatless", "sweet"],
    ingredients: "250 g Milchreis\n1 l Milch\n2 EL Zucker\n1 Prise Salz\n1 TL Zimt",
    steps: "Milch mit Zucker und Salz aufkochen.\nMilchreis einrühren und bei kleinster Hitze etwa 30 Minuten quellen lassen, oft umrühren.\nMit Zimt und Zucker oder Obst servieren.",
    thermomixSteps: "Milch, Milchreis, Zucker und Salz in den Mixtopf geben.\nGarkörbchen statt Messbecher aufsetzen und 35 Min./90 °C/Linkslauf/Stufe 1 garen.\n10 Minuten im geschlossenen Mixtopf nachquellen lassen.\nMit Zimt und Zucker oder Obst servieren.",
  },
  {
    name: "Pizza vom Blech", minutes: 90, categories: ["oven", "meat"],
    ingredients: "500 g Mehl\n1 Packung Trockenhefe\n300 ml Wasser\n2 EL Olivenöl\n1 TL Salz\n400 g passierte Tomaten\n1 TL Oregano\n250 g Mozzarella\n100 g Salami",
    steps: "Mehl, Hefe und Salz mischen, lauwarmes Wasser und Öl zugeben und 8 Minuten kneten.\nTeig abgedeckt etwa 1 Stunde gehen lassen.\nAuf einem Blech ausrollen.\nTomaten mit Oregano und Salz würzen, verstreichen und die Pizza belegen.\nBei 230 °C Ober-/Unterhitze 15 bis 18 Minuten backen.",
    thermomixSteps: "Wasser und Hefe in den Mixtopf geben und 2 Min./37 °C/Stufe 2 erwärmen.\nMehl, Öl und Salz zugeben und 3 Min./Teigknetstufe kneten.\nTeig in einer Schüssel abgedeckt etwa 1 Stunde gehen lassen.\nAuf einem Blech ausrollen, mit gewürzten Tomaten bestreichen und belegen.\nIm Ofen bei 230 °C Ober-/Unterhitze 15 bis 18 Minuten backen.",
  },
  {
    name: "Flammkuchen", minutes: 30, categories: ["oven", "meat"],
    ingredients: "2 Packungen Flammkuchenteig\n200 g Crème fraîche\n150 g Speckwürfel\n2 Zwiebeln",
    steps: "Zwiebeln in dünne Ringe schneiden.\nTeig ausrollen und mit Crème fraîche bestreichen, salzen und pfeffern.\nSpeck und Zwiebeln darauf verteilen.\nBei 220 °C Ober-/Unterhitze etwa 12 Minuten knusprig backen.",
    airfryerSteps: "Zwiebeln in dünne Ringe schneiden.\nTeig auf Korbgröße zuschneiden, mit Crème fraîche bestreichen, salzen und pfeffern.\nSpeck und Zwiebeln darauf verteilen und leicht andrücken, damit nichts hochfliegt.\nPortionsweise bei 190 °C 7 bis 9 Minuten knusprig backen.",
  },
  {
    name: "Hähnchenschnitzel mit Kartoffelecken", minutes: 50, categories: ["meat"],
    ingredients: "4 Hähnchenschnitzel\n800 g Kartoffeln\n80 g Mehl\n2 Eier\n150 g Semmelbrösel\n1 TL Paprikapulver\n6 EL Öl",
    steps: "Kartoffeln in Ecken schneiden, mit etwas Öl, Paprika und Salz mischen und bei 200 °C Ober-/Unterhitze etwa 35 Minuten backen.\nSchnitzel salzen und nacheinander in Mehl, verquirltem Ei und Semmelbröseln wenden.\nIm restlichen heißen Öl von jeder Seite 3 bis 4 Minuten goldbraun braten.\nEin dickes Stück anschneiden: Das Fleisch darf innen nicht mehr rosa sein.",
    airfryerSteps: "Kartoffeln in Ecken schneiden und mit etwas Öl, Paprika und Salz mischen.\nBei 200 °C 20 bis 25 Minuten garen und zwischendurch zweimal schütteln. Danach warm halten.\nSchnitzel salzen, in Mehl, verquirltem Ei und Semmelbröseln wenden und mit Öl bepinseln.\nNebeneinander bei 190 °C 12 bis 14 Minuten garen und nach der Hälfte wenden.\nEin dickes Stück anschneiden: Das Fleisch darf innen nicht mehr rosa sein.",
  },
  {
    name: "Chicken Nuggets mit Gurkensalat", minutes: 35, categories: ["meat"],
    ingredients: "600 g Hähnchenbrust\n2 Eier\n60 g Mehl\n150 g Cornflakes\n4 EL Öl\n1 Salatgurke\n150 g Joghurt\n1 EL Zitronensaft",
    steps: "Cornflakes grob zerbröseln. Hähnchen in mundgerechte Stücke schneiden und salzen.\nStücke in Mehl, verquirltem Ei und Cornflakes wenden und auf ein Blech legen.\nMit Öl beträufeln und bei 200 °C Ober-/Unterhitze etwa 18 Minuten backen, einmal wenden.\nGurke hobeln und mit Joghurt, Zitronensaft, Salz und Pfeffer mischen.\nEin dickes Nugget anschneiden: Das Fleisch darf innen nicht mehr rosa sein.",
    airfryerSteps: "Cornflakes grob zerbröseln. Hähnchen in mundgerechte Stücke schneiden und salzen.\nStücke in Mehl, verquirltem Ei und Cornflakes wenden und mit Öl bepinseln.\nNebeneinander bei 200 °C 10 bis 12 Minuten garen und nach der Hälfte wenden.\nGurke hobeln und mit Joghurt, Zitronensaft, Salz und Pfeffer mischen.\nEin dickes Nugget anschneiden: Das Fleisch darf innen nicht mehr rosa sein.",
  },
  {
    name: "Hähnchenschenkel mit Ofengemüse", minutes: 60, categories: ["oven", "meat"],
    ingredients: "4 Hähnchenschenkel\n600 g Kartoffeln\n3 Möhren\n1 Zucchini\n1 Paprika\n3 EL Öl\n2 TL Paprikapulver\n1 TL Rosmarin",
    steps: "Öl mit Paprika, Salz und Pfeffer verrühren und die Schenkel damit einreiben.\nKartoffeln und Möhren klein schneiden, mit Rosmarin und etwas Öl auf einem Blech mischen und die Schenkel darauflegen.\nBei 200 °C Ober-/Unterhitze 25 Minuten backen.\nZucchini und Paprika in Stücken zugeben und weitere 20 Minuten backen.\nAm Knochen anstechen: Der Saft muss klar sein.",
    airfryerSteps: "Öl mit Paprika, Salz und Pfeffer verrühren. Die Schenkel mit der Hälfte einreiben.\nSchenkel mit der Haut nach unten bei 180 °C 15 Minuten garen, wenden und weitere 12 bis 15 Minuten garen.\nAm Knochen anstechen: Der Saft muss klar sein. Schenkel warm halten.\nGemüse klein schneiden und mit Rosmarin und dem restlichen Öl mischen.\nKartoffeln und Möhren bei 190 °C 12 Minuten garen, Zucchini und Paprika zugeben und weitere 8 bis 10 Minuten garen.",
  },
  {
    name: "Hähnchen-Curry mit Reis", minutes: 35, categories: ["meat"],
    ingredients: "500 g Hähnchenbrust\n300 g Reis\n1 Zwiebel\n1 Paprika\n200 g Zuckerschoten\n1 EL Öl\n2 TL Currypulver\n400 ml Kokosmilch",
    steps: "Reis nach Packung kochen.\nHähnchen würfeln, Gemüse klein schneiden.\nHähnchen im heißen Öl rundum anbraten, Zwiebel und Curry kurz mitbraten.\nKokosmilch und Paprika zugeben und 8 Minuten köcheln.\nZuckerschoten zugeben und 4 Minuten mitgaren, bis das Hähnchen ganz durch ist. Mit Salz abschmecken.",
  },
  {
    name: "Geschnetzeltes mit Champignons", minutes: 30, categories: ["meat"],
    ingredients: "500 g Schweineschnitzel\n300 g Champignons\n1 Zwiebel\n2 EL Öl\n200 ml Sahne\n150 ml Gemüsebrühe\n1 TL Senf\n400 g Spätzle",
    steps: "Fleisch in Streifen schneiden, Champignons und Zwiebel in Scheiben.\nFleisch im heißen Öl portionsweise scharf anbraten und herausnehmen.\nZwiebel und Champignons braten, bis keine Flüssigkeit mehr da ist.\nBrühe, Sahne und Senf zugeben und 5 Minuten köcheln.\nFleisch wieder zugeben, kurz erhitzen und mit den gegarten Spätzle servieren.",
  },
  {
    name: "Frikadellen mit Kartoffelpüree", minutes: 45, categories: ["meat"],
    ingredients: "500 g gemischtes Hack\n1 Brötchen\n1 Zwiebel\n1 Ei\n1 TL Senf\n3 EL Öl\n1 kg mehligkochende Kartoffeln\n200 ml Milch\n30 g Butter\n1 Prise Muskat",
    steps: "Kartoffeln schälen, würfeln und in Salzwasser 20 Minuten kochen.\nBrötchen in Wasser einweichen und ausdrücken, Zwiebel fein würfeln.\nHack, Brötchen, Zwiebel, Ei, Senf, Salz und Pfeffer verkneten und flache Frikadellen formen.\nIm heißen Öl von jeder Seite 5 bis 6 Minuten braten, bis sie ganz durch sind.\nKartoffeln abgießen, mit heißer Milch und Butter stampfen und mit Muskat würzen.",
    thermomixSteps: "Kartoffeln in Stücken mit Milch und Salz in den Mixtopf geben. Rühraufsatz einsetzen und 25 bis 30 Min./95 °C/Stufe 1 garen, Garkörbchen statt Messbecher aufsetzen.\nButter und Muskat zugeben und 20 Sek./Stufe 3 zu Püree rühren. Umfüllen und warm halten.\nBrötchen in Wasser einweichen und ausdrücken. Zwiebel im gespülten Mixtopf 5 Sek./Stufe 5 zerkleinern.\nHack, Brötchen, Ei, Senf, Salz und Pfeffer zugeben und 1 Min./Linkslauf/Stufe 3 mischen.\nFlache Frikadellen formen und im heißen Öl von jeder Seite 5 bis 6 Minuten braten, bis sie ganz durch sind.",
    airfryerSteps: "Kartoffeln schälen, würfeln und in Salzwasser 20 Minuten kochen.\nBrötchen in Wasser einweichen und ausdrücken, Zwiebel fein würfeln.\nHack, Brötchen, Zwiebel, Ei, Senf, Salz und Pfeffer verkneten, flache Frikadellen formen und mit Öl bepinseln.\nNebeneinander bei 180 °C 12 bis 15 Minuten garen, nach der Hälfte wenden. Sie müssen innen ganz durch sein.\nKartoffeln abgießen, mit heißer Milch und Butter stampfen und mit Muskat würzen.",
  },
  {
    name: "Bratwurst mit Kartoffelsalat", minutes: 50, categories: ["meat"],
    ingredients: "8 Bratwürste\n1 kg festkochende Kartoffeln\n1 Zwiebel\n200 ml Gemüsebrühe\n4 EL Essig\n1 EL Senf\n5 EL Öl\n1 Bund Schnittlauch",
    steps: "Kartoffeln mit Schale etwa 20 Minuten kochen, pellen und in Scheiben schneiden.\nZwiebel fein würfeln, mit heißer Brühe, Essig und Senf verrühren und über die warmen Kartoffeln gießen.\nDen größten Teil des Öls unterheben, 20 Minuten ziehen lassen und mit Salz, Pfeffer und Schnittlauch abschmecken.\nBratwürste im restlichen Öl bei mittlerer Hitze rundum braun und ganz durch braten.",
    airfryerSteps: "Kartoffeln mit Schale etwa 20 Minuten kochen, pellen und in Scheiben schneiden.\nZwiebel fein würfeln, mit heißer Brühe, Essig und Senf verrühren und über die warmen Kartoffeln gießen.\nÖl unterheben, 20 Minuten ziehen lassen und mit Salz, Pfeffer und Schnittlauch abschmecken.\nBratwürste nebeneinander bei 180 °C 12 bis 15 Minuten garen und zwischendurch wenden. Sie müssen ganz durch sein.",
  },
  {
    name: "Gulasch", minutes: 150, categories: ["meat"],
    ingredients: "800 g Rindergulasch\n600 g Zwiebeln\n2 EL Öl\n2 EL Tomatenmark\n2 EL Paprikapulver\n700 ml Rinderbrühe\n1 Lorbeerblatt\n400 g Nudeln",
    steps: "Zwiebeln würfeln. Fleisch im heißen Öl portionsweise scharf anbraten und herausnehmen.\nZwiebeln goldbraun braten, Tomatenmark kurz mitrösten und Paprika einrühren.\nFleisch, Brühe und Lorbeer zugeben und zugedeckt etwa 2 Stunden leise schmoren, bis das Fleisch zart ist.\nNudeln kochen, Gulasch mit Salz und Pfeffer abschmecken.",
  },
  {
    name: "Gefüllte Paprika", minutes: 65, categories: ["oven", "meat"],
    ingredients: "4 Paprika\n400 g Rinderhack\n100 g Reis\n1 Zwiebel\n1 Ei\n500 g passierte Tomaten\n200 ml Gemüsebrühe\n1 TL Paprikapulver",
    steps: "Reis kochen und abkühlen lassen. Deckel der Paprika abschneiden und entkernen.\nZwiebel fein würfeln, mit Hack, Reis, Ei, Paprikapulver, Salz und Pfeffer verkneten und die Paprika füllen.\nTomaten und Brühe in eine Form geben, würzen und die Paprika hineinsetzen.\nBei 180 °C Ober-/Unterhitze etwa 45 Minuten garen, bis die Füllung ganz durch ist.",
    airfryerSteps: "Reis kochen und abkühlen lassen. Deckel der Paprika abschneiden und entkernen.\nZwiebel fein würfeln, mit Hack, Reis, Ei, Paprikapulver, Salz und Pfeffer verkneten und die Paprika füllen.\nAufrecht in den Korb stellen und bei 170 °C 25 bis 30 Minuten garen, bis die Füllung ganz durch ist.\nTomaten und Brühe im Topf 10 Minuten köcheln, würzen und dazu servieren.",
  },
  {
    name: "Ofenlachs mit Brokkoli", minutes: 30, categories: ["oven", "fish"],
    ingredients: "4 Lachsfilets\n500 g Brokkoli\n300 g Reis\n2 EL Olivenöl\n1 Zitrone\n200 g Kräuterquark",
    steps: "Reis nach Packung kochen.\nBrokkoli in Röschen teilen, mit der Hälfte des Öls und Salz auf ein Blech geben und bei 200 °C Ober-/Unterhitze 8 Minuten vorgaren.\nLachs mit restlichem Öl, Salz und Zitronensaft würzen, dazulegen und weitere 12 Minuten garen.\nMit Kräuterquark servieren.",
    thermomixSteps: "Wasser bis 1 Liter in den Mixtopf füllen, Salz zugeben, Garkörbchen einhängen und den Reis einwiegen.\nBrokkoli in Röschen in den Varoma legen, den gewürzten Lachs auf den mit Backpapier belegten Einlegeboden.\nVaroma aufsetzen und 22 bis 25 Min./Varoma/Stufe 2 garen. Der Lachs soll sich leicht zerteilen lassen.\nMit Zitrone und Kräuterquark servieren.",
    airfryerSteps: "Reis nach Packung kochen.\nBrokkoli in Röschen teilen, mit der Hälfte des Öls und Salz mischen und bei 180 °C 8 bis 10 Minuten garen. Warm halten.\nLachs mit restlichem Öl, Salz und Zitronensaft würzen.\nLachs bei 180 °C 10 bis 12 Minuten garen, bis er sich leicht zerteilen lässt.\nMit Kräuterquark servieren.",
  },
  {
    name: "Fischstäbchen mit Kartoffelpüree und Spinat", minutes: 35, categories: ["fish"],
    ingredients: "16 Fischstäbchen\n1 kg mehligkochende Kartoffeln\n200 ml Milch\n30 g Butter\n600 g Rahmspinat\n2 EL Öl",
    steps: "Kartoffeln schälen, würfeln und in Salzwasser 20 Minuten kochen.\nSpinat im Topf langsam erwärmen.\nFischstäbchen im Öl nach Packung goldbraun braten.\nKartoffeln abgießen und mit heißer Milch, Butter und Salz stampfen.",
    airfryerSteps: "Kartoffeln schälen, würfeln und in Salzwasser 20 Minuten kochen.\nSpinat im Topf langsam erwärmen.\nGefrorene Fischstäbchen ohne Öl nebeneinander bei 200 °C 10 bis 12 Minuten garen und einmal wenden.\nKartoffeln abgießen und mit heißer Milch, Butter und Salz stampfen.",
  },
  {
    name: "Ofenkartoffeln mit Kräuterquark", minutes: 65, categories: ["oven", "meatless"],
    ingredients: "8 große Kartoffeln\n2 EL Öl\n500 g Quark\n100 ml Milch\n1 Bund Schnittlauch\n1 Salatgurke",
    steps: "Kartoffeln waschen, mehrfach einstechen, mit Öl und Salz einreiben.\nBei 200 °C Ober-/Unterhitze etwa 55 Minuten backen, bis sie weich sind.\nQuark mit Milch, Schnittlauch, Salz und Pfeffer glatt rühren.\nGurke klein schneiden, Kartoffeln aufbrechen und mit Quark füllen.",
    airfryerSteps: "Kartoffeln waschen, mehrfach einstechen, mit Öl und Salz einreiben.\nBei 200 °C 35 bis 40 Minuten garen und nach der Hälfte wenden. Ein Messer muss leicht hineingleiten.\nQuark mit Milch, Schnittlauch, Salz und Pfeffer glatt rühren.\nGurke klein schneiden, Kartoffeln aufbrechen und mit Quark füllen.",
  },
  {
    name: "Gemüsepfanne mit Reis", minutes: 30, categories: ["meatless"],
    ingredients: "300 g Reis\n1 Zucchini\n1 Paprika\n2 Möhren\n200 g Champignons\n1 Zwiebel\n2 EL Öl\n4 EL Sojasoße",
    steps: "Reis nach Packung kochen.\nGemüse in dünne Streifen oder Scheiben schneiden.\nMöhren und Zwiebel im heißen Öl 4 Minuten braten.\nRestliches Gemüse zugeben und weitere 6 Minuten braten.\nReis und Sojasoße unterheben und abschmecken.",
  },
  {
    name: "Pilzrisotto", minutes: 35, categories: ["meatless"],
    ingredients: "320 g Risottoreis\n300 g Champignons\n1 Zwiebel\n40 g Butter\n1 l Gemüsebrühe\n80 g Parmesan",
    steps: "Zwiebel fein würfeln, Champignons in Scheiben schneiden.\nChampignons in etwas Butter braten und beiseitestellen.\nZwiebel in Butter glasig dünsten und den Reis 2 Minuten mitrühren.\nHeiße Brühe nach und nach zugeben und unter Rühren etwa 20 Minuten garen.\nChampignons, Parmesan und restliche Butter unterheben und abschmecken.",
    thermomixSteps: "Parmesan in Stücken 10 Sek./Stufe 10 reiben und umfüllen.\nZwiebel 5 Sek./Stufe 5 zerkleinern, die Hälfte der Butter zugeben und 3 Min./120 °C/Stufe 1 dünsten.\nReis zugeben und 3 Min./120 °C/Linkslauf/Stufe 1 andünsten.\nBrühe zugeben und mit dem Spatel einmal über den Topfboden rühren. Garkörbchen statt Messbecher aufsetzen und 16 bis 18 Min./100 °C/Linkslauf/Stufe 1 garen.\nChampignons währenddessen in der Pfanne braten.\nParmesan, restliche Butter und Champignons mit dem Spatel unterheben und 2 Minuten ruhen lassen.",
  },
  {
    name: "Wraps mit Hähnchen", minutes: 25, categories: ["meat"],
    ingredients: "8 Weizentortillas\n400 g Hähnchenbrust\n1 EL Öl\n1 Dose Mais\n1 Paprika\n1 Kopfsalat\n200 g Crème fraîche\n100 g geriebener Käse\n1 TL Paprikapulver",
    steps: "Hähnchen in Streifen schneiden und mit Paprikapulver, Salz und Pfeffer würzen.\nIm heißen Öl 6 bis 8 Minuten braten, bis es ganz durch ist.\nPaprika in Streifen schneiden, Salat waschen und zupfen, Mais abgießen.\nTortillas kurz erwärmen, mit Crème fraîche bestreichen, belegen und einrollen.",
    airfryerSteps: "Hähnchen in Streifen schneiden, mit Öl, Paprikapulver, Salz und Pfeffer mischen.\nNebeneinander bei 190 °C 9 bis 11 Minuten garen und einmal schütteln. Es muss ganz durch sein.\nPaprika in Streifen schneiden, Salat waschen und zupfen, Mais abgießen.\nTortillas kurz erwärmen, mit Crème fraîche bestreichen, belegen und einrollen.",
  },
];

export const starterRecipes = recipes.map((recipe) => ({ ...recipe, key: dishKey(recipe.name) }));
