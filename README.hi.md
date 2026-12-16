<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.md">English</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/mcp-tool-shop-org/brand/main/logos/storyboard-os/readme.png" alt="Storyboard OS — Visual Stories. Structured. Implemented." width="550" />
</p>

<p align="center">
  <a href="https://github.com/mcp-tool-shop-org/storyboard-os/actions/workflows/ci.yml"><img src="https://github.com/mcp-tool-shop-org/storyboard-os/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="https://mcp-tool-shop-org.github.io/storyboard-os/"><img src="https://img.shields.io/badge/landing-Pages-0ea5e9.svg" alt="Landing page" /></a>
  <a href="https://www.npmjs.com/package/@storyboard-os/core"><img src="https://img.shields.io/npm/v/@storyboard-os/core.svg" alt="npm @storyboard-os/core" /></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/mcp-tool-shop-org/storyboard-os"><img src="https://api.scorecard.dev/projects/github.com/mcp-tool-shop-org/storyboard-os/badge" alt="OpenSSF Scorecard" /></a>
  <a href="https://www.bestpractices.dev/en/projects/17826"><img src="https://www.bestpractices.dev/projects/17826/badge" alt="OpenSSF Best Practices" /></a>
</p>


---

एक कार्यान्वयन योग्य कथा के लिए दृश्य कहानी-संरचना लेखक मंच — खोज, अभियान, सिनेमाई दृश्य, पटकथा, और उन सभी को जोड़ने वाली उत्पादन तर्क — एक एयर-गैप्ड CLI साइडकार और stdio MCP v2 सर्वर के साथ जोड़ा गया।

**चार क्षेत्र, एक मंच:**

| क्षेत्र | डोमेन |
|---|---|
| `rpg-storyboard` | RPG खोज / गेम कथा — कार्यान्वयन के लिए तैयार लेखक मंच + गॉडोट `.tres` |
| `marketing-storyboard` | अभियान लॉन्च — फॉरवर्ड-डीएजी महत्वपूर्ण पथ, टारजान एससीसी चक्र पहचान, अनुमोदन द्वार + सीएसवी/जेएसओएन कार्य |
| `cinematic-storyboard` | ट्रेलर / कटसीन / व्याख्यात्मक वीडियो — उत्पादन स्टोरीबोर्डिंग, पूर्ववत करने योग्य कस्टम रील्स + अनरियल सीक्वेंसर जेएसओएन |
| `screenplay-storyboard` | पटकथा संरचना — टेबल-रीड संकेत, दोहरी संवाद, पृष्ठ अष्टक + फाउंटेन 1.1 और फाइनल ड्राफ्ट `.fdx` |

ये सभी चार उत्पाद हैं, डेमो नहीं। इनमें से कोई भी दूसरे से आयात नहीं करता है।

---

## स्टोरीबोर्ड ओएस क्या है

**कार्यान्वयन योग्य कथा** को डिजाइन करने के लिए एक संरचित बोर्ड। कैनवस पर प्रत्येक फ्रेम एक बीट, शॉट या दृश्य होता है जिसमें:
- प्रवेश और निकास स्थितियाँ (या स्लगलाइन, कैमरा भाषा, ग्राहक स्थितियाँ)
- स्थिति परिवर्तन (फ्लैग, चर, विश्व-स्थिति, सेटअप/पेऑफ आर्क)
- उत्पादन चरण के लिए आवश्यक संपत्ति
- पास/फेल जांच के साथ परीक्षण मानदंड
- कार्यान्वयन चेकलिस्ट

यह बोर्ड केवल कहानी अनुक्रम ही नहीं, बल्कि उत्पादन तर्क को भी दृश्यमान बनाता है। कनेक्शन डोमेन अर्थ रखते हैं — पसंद शाखाएँ, परिणाम आर्क, अनुमोदन द्वार, मिलान कट, सेटअप/पेऑफ लिंक। पूर्ण टोपोलॉजी सीआरयूडी (`TopologyToolbar`), 50-चरण पूर्ववत/फिर से करें, और साइड-बाय-साइड तुलनात्मक पैच समीक्षा (`PatchReviewDrawer`) सभी चार क्षेत्रों में उपलब्ध हैं।

## स्टोरीबोर्ड ओएस क्या नहीं है

- एक सामान्य आरेखण या व्हाइटबोर्ड उपकरण
- एक सत्र चलाने वाला या जीएम सहायक
- एक विश्व-निर्माण विकी या ज्ञानकोश
- एक परियोजना-प्रबंधन या शेड्यूलिंग उपकरण (कोई नियत तारीखें नहीं, कोई मालिक असाइनमेंट नहीं, कोई बजट नहीं)
- एक एआई ऑटो-वायरिंग उपकरण (फ़ीचर पास C3 चुपचाप ग्राफ पीढ़ी को रोकता है; एजेंट 2-4 तुलनात्मक भिन्नताओं का प्रस्ताव करते हैं और मानव पूर्ववत स्टैक पर प्रतिबद्ध होता है)

यदि कोई पाठक इसे इनमें से किसी के लिए गलत समझ सकता है, तो उत्पाद भटक गया है।

---

## लेखन क्षमताएं (सभी 4 क्षेत्र)

सभी चार क्षेत्रों में, एक लेखक ब्राउज़र छोड़ने के बिना, शुरुआत से लेकर संकलित वितरण योग्य तक एक पूर्ण परियोजना बना सकता है:

| क्षमता | आपको क्या मिलता है |
|---|---|
| **Local-first projects** | 12 गोल्ड टेम्पलेट्स से शुरुआत करें (प्रत्येक वर्टिकल के लिए तीन) और संपादन को स्थानीय रूप से अलग-अलग वर्टिकल IndexedDB स्टोर में सहेजें। |
| **पूर्ण टोपोलॉजी सीआरयूडी और पूर्ववत/फिर से करें** | साझा `TopologyToolbar` का उपयोग करके 50-चरण `Ctrl+Z` / `Ctrl+Shift+Z` इतिहास और 750ms ड्रैग कोएलेसिंग के साथ फ़्रेम/कनेक्शन जोड़ें, डुप्लिकेट करें, वायर करें और कैस्केड-डिलीट करें |
| **इनलाइन विशिष्टता और प्रगति ट्रैकिंग** | सभी डोमेन विशिष्टता फ़ील्ड को इनलाइन में संपादित करें; चेकलिस्ट और परीक्षण मानदंडों को `project.progress` में जांचें बिना विशिष्टता स्ट्रिंग को बदले |
| **Derived board signals** | आरपीजी तत्परता (`STATE`/`SPEC`), मार्केटिंग फॉरवर्ड-डीएजी महत्वपूर्ण पथ + टारजान एससीसी (`MARKETING_DEPENDENCY_CYCLE`), सिनेमाई उत्पादन संकेत + पूर्ववत करने योग्य रील्स, पटकथा टेबल-रीड संकेत (`P`) |
| **Lossless Project Packs** | प्रगतिशील क्रोमियम फ़ाइल सिस्टम एक्सेस एपीआई समर्थन (`Save Pack`) और सख्त C3/C4 आयात सुरक्षा उपायों के साथ `.storyboard.json` (`schemaVersion: 1`) को निर्यात/आयात करें। |
| **पोर्टेबल C4 हैंडऑफ़ और Post-C4 कंपाइलर** | लाइव मार्कडाउन + स्कीमा-वैलिडेटेड JSON (`formatVersion` 1 या 3) को फिर से जेनरेट करें, फिर इसे सख्ती से post-C4 को गॉडोट 4, ओडब्ल्यूएएसपी-सुरक्षित सीएसवी/जेएसओएन, अनरियल सीक्वेंसर जेएसओएन, फाउंटेन 1.1, या फाइनल ड्राफ्ट v5 में कंपाइल करें। |
| **एयर-गैप्ड CLI साइडकार और MCP v2** | निरीक्षण करें, मान्य करें, संकेत-जांच करें, अंतर करें, संकलित करें और 2-4 तुलनात्मक `.storyboard-patch.json` भिन्नताओं का प्रस्ताव `storyboard-os` या केवल stdio `@storyboard-os/mcp` के माध्यम से करें, फिर ब्राउज़र `PatchReviewDrawer` में समीक्षा करें और प्रतिबद्ध करें |

---

## पैकेज

| पैकेज | इसमें क्या है |
|---|---|
| `@storyboard-os/core` | सामान्य स्टोरीबोर्ड आदिम: फ़्रेम, कनेक्शन, अपरिवर्तनीय टियर-0 ग्राफ सीआरयूडी, टारजान एससीसी, चक्र-सुरक्षित काह्न ऑर्डरिंग, फ़ीचर पास C3 तुलनात्मक पैच प्रस्ताव, संरचनात्मक सत्यापन। शून्य रनटाइम निर्भरता। |
| `@storyboard-os/routing` | सममित यूआरएल निर्माण और शून्य-थ्रो रूट पार्सिंग (`parseBoardRoute` / `parseProjectRoute`)। शून्य रनटाइम निर्भरता। |
| `@storyboard-os/storage` | डोमेन-अज्ञेयवादी IndexedDB परियोजना भंडार जिसमें क्रमबद्ध एसिंक्रोनस राइट क्यू, `localStorage` फॉलबैक/माइग्रेशन, दूषित-रिकॉर्ड संगरोध और `.storyboard.json` प्रोजेक्ट पैक हैं जो हैंडऑफ़ (`HANDOFF_NOT_PROJECT_PACK`) और पैच प्रस्तावों (`PATCH_PROPOSAL_REQUIRES_REVIEW`) से सुरक्षित हैं। शून्य रनटाइम निर्भरता। |
| `@storyboard-os/canvas` | कोनवा कैनवस रेंडरर: फ़्रेम, कनेक्शन, `ViewportHandle`, `findSpawnPosition`, `boardKey` autoFit, C2 ग्लैंस बैज, एआरआईए लिस्टबॉक्स। शुद्ध कोनवा + रिएक्ट पीयर। |
| `@storyboard-os/rpg-domain` | आरपीजी गेम-लेखन अनुबंध: 7 फ्रेम प्रकार, 3 टेम्पलेट, तत्परता मॉडल, टोपोलॉजिकल हैंडऑफ़ (`formatVersion: 1`), Post-C4 गॉडोट `.tres` कंपाइलर, टोलहाउस लेजर डेमो क्वेस्ट। |
| `@storyboard-os/marketing-domain` | मार्केटिंग अभियान-कार्यान्वयन अनुबंध: 9 फ्रेम प्रकार, प्री-लॉन्च फॉरवर्ड प्रोजेक्शन + टारजान एससीसी चक्र पहचान, अनुमोदन द्वार, माप लूप, `formatVersion: 1` हैंडऑफ़, Post-C4 ओडब्ल्यूएएसपी-सुरक्षित सीएसवी/जेएसओएन कार्य कंपाइलर। |
| `@storyboard-os/cinematic-domain` | सिनेमाई उत्पादन अनुबंध: 9 शॉट प्रकार, संरचित कैमरा भाषा, वीएफएक्स/ऑडियो/निरंतरता संकेत, बहु-अनुक्रम पूर्ववत करने योग्य रील्स, `formatVersion: 3` उत्पादन संक्षिप्त, Post-C4 अनरियल सीक्वेंसर जेएसओएन कंपाइलर। |
| `@storyboard-os/screenplay-domain` | स्क्रीनप्ले संरचना अनुबंध: 8 फ्रेम प्रकार, 7 नाटकीय कनेक्शन प्रकार, टेबल-रीड संकेत, दोहरी संवाद, स्क्रिप्ट समय, 3 टेम्पलेट, `formatVersion: 1` हैंडऑफ़, Post-C4 फाउंटेन 1.1 और फाइनल ड्राफ्ट v5 (`.fdx`) कंपाइलर। |
| `@storyboard-os/sidecar` | एयर-गैप्ड नोड `>=22.13` सीएलआई (`storyboard-os`) `WorkspaceSandbox` प्रतिबंध के साथ, संरचित एग्जिट कोड (`0` से `3` तक), और सभी चार वर्टिकल में 9 कमांड। कोई बाहरी एनपीएम निर्भरता नहीं। |
| `@storyboard-os/mcp` | केवल stdio MCP v2 सर्वर (`storyboard-os-mcp`, आधिकारिक MCP रजिस्ट्री `io.github.mcp-tool-shop-org/storyboard-os`) 4-संकेत `ToolAnnotations`, केवल-पढ़ने योग्य संसाधनों और कोड में शून्य पैक-परिवर्तन उपकरण के साथ 9 C3-सुरक्षित उपकरण उजागर करता है। |

*(आंतरिक कार्यक्षेत्र `packages/storyboard-app-shell` `"private": true` है और साझा रिएक्ट क्रोम, 50-चरण `useProjectHistory`, `TopologyToolbar`, `PatchReviewDrawer` और चार एस्ट्रो ऐप्स के लिए प्रगतिशील फ़ाइल सिस्टम एक्सेस हेल्पर को समेकित करता है।)*

## ऐप्स

| ऐप | यह क्या है |
|---|---|
| `rpg-storyboard` | एस्ट्रो 7 आरपीजी क्वेस्ट-लेखन वर्टिकल (`/projects`, `/templates`, `/storyboards/*`)। |
| `marketing-storyboard` | एस्ट्रो 7 अभियान-कार्यान्वयन वर्टिकल (`/projects`, `/campaigns/*`)। |
| `cinematic-storyboard` | एस्ट्रो 7 सिनेमैटिक प्रोडक्शन और कस्टम रील वर्टिकल (`/projects`, `/sequences/*`, `/reels/*`)। |
| `screenplay-storyboard` | एस्ट्रो 7 पटकथा संरचना, टेबल-रीड और फाउंटेन/एफडीएक्स वर्टिकल (`/projects`, `/templates`, `/scenes/*`)। |

---

## आर्किटेक्चर

स्टोरीबोर्ड ओएस 20 एटलस-प्रवर्तित सीमाओं में दो शून्य-एग्रेस प्लेन को अलग करता है:

```
Browser plane (static Astro 7 apps, strict connect-src 'none' CSP)
├── apps/rpg-storyboard        → rpg-domain, app-shell (private), canvas, routing, storage ('rpg-sb')
├── apps/marketing-storyboard  → marketing-domain, app-shell (private), canvas, routing, storage ('marketing-sb')
├── apps/cinematic-storyboard  → cinematic-domain, app-shell (private), canvas, routing, storage ('cinematic-sb')
└── apps/screenplay-storyboard → screenplay-domain, app-shell (private), canvas, routing, storage ('screenplay-sb')

Node local filesystem plane (zero network egress, WorkspaceSandbox)
├── @storyboard-os/sidecar     → core, storage, all 4 domain packages (0 external npm deps)
└── @storyboard-os/mcp         → sidecar, core, @modelcontextprotocol/server, zod (stdio-only v2)
```

डोमेन पैकेज केवल `@storyboard-os/core` आयात करते हैं और कभी भी एक-दूसरे से आयात नहीं करते हैं। ब्राउज़र ↔ सीएलआई/एमसीपी सहयोग सख्ती से स्थानीय `.storyboard.json` प्रोजेक्ट पैक्स और `.storyboard-patch.json` कंट्रास्टिव पैच प्रस्तावों के माध्यम से होता है - कभी भी लोकलहोस्ट सॉकेट के माध्यम से नहीं।

पूर्ण विवरण के लिए [`docs/architecture.md`](docs/architecture.md) देखें।

---

## त्वरित शुरुआत

<!-- AUTOGEN-NOTE: Snapshot values (1580 tests, 107 pages) below are manually updated.
     Verify with: pnpm test (test count), pnpm build (page count).
     See docs/snapshot-checklist.md for every location that holds these snapshots. -->

```bash
pnpm install
pnpm dev              # starts rpg-storyboard at 127.0.0.1:4321
pnpm dev:marketing    # starts marketing-storyboard
pnpm dev:cinematic    # starts cinematic-storyboard
pnpm dev:screenplay   # starts screenplay-storyboard
pnpm test             # runs all package + app tests (1580 tests)
pnpm build            # builds all 4 apps (107 pages)
pnpm verify           # SPDX + docs + build + versions + pack + check + test + apps
```

**सीएलआई साइडकार और एमसीपी सर्वर:**

```bash
# Inspect, validate, or compile a local .storyboard.json pack (read-only by default)
npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json
npx @storyboard-os/sidecar compile ./script.storyboard.json --target fdx --out ./script.fdx --allow-write

# Launch the stdio-only MCP v2 server confined to a local project directory
npx @storyboard-os/mcp --workspace ./my-storyboards
```

आवश्यकताएं: नोड ≥ 22.13, पीएनपीएम ≥ 11।

---

## ट्रस्ट मॉडल

स्टोरीबोर्ड ओएस शून्य रनटाइम नेटवर्क एग्रेस और शून्य टेलीमेट्री के साथ **दो सख्ती से अलग स्थानीय प्लेन** में संचालित होता है:

- **ब्राउज़र प्लेन (`connect-src 'none'` सीएसपी):** सभी चार वर्टिकल ऐप्स स्टैटिक एचटीएमएल/जेएस साइटें हैं जो सख्त ब्राउज़र `Content-Security-Policy` हेडर (`connect-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`) लागू करती हैं। अधिकृत प्रोजेक्ट डेटा को सख्ती से अलग-अलग वर्टिकल IndexedDB डेटाबेस (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`, `localStorage` फॉलबैक के साथ) में संग्रहीत किया जाता है। स्टैटिक एसएसजी संदर्भ मार्ग कभी भी ब्राउज़र स्टोरेज को नहीं छूते हैं। दोषरहित `.storyboard.json` प्रोजेक्ट पैक और `.storyboard-patch.json` समीक्षा प्रवाह केवल स्पष्ट उपयोगकर्ता-आरंभित फ़ाइल पिकर/डाउनलोड का उपयोग करते हैं।
- **नोड लोकल फ़ाइलसिस्टम प्लेन (`@storyboard-os/sidecar` और `@storyboard-os/mcp`):** `WorkspaceSandbox` के माध्यम से सख्ती से `--workspace` तक सीमित (`fs.realpath` पाथ ट्रैवर्सल, सिमलिनक्स, `.git/`, `.env*`, `node_modules/` और `>10 MiB` पेलोड को ब्लॉक करता है)। डिफ़ॉल्ट रूप से केवल-पढ़ने के लिए (`--allow-write` और `--allow-overwrite` स्पष्ट ऑप्ट-इन हैं)। `@storyboard-os/mcp` केवल stdio (`openWorldHint: false`) पर चलता है और कोड में **शून्य पैक-परिवर्तन उपकरण** को उजागर करता है (फ़ीचर पास C3)।
- **डेटा जिस पर कोई कार्रवाई नहीं की जाती:** कोई क्रेडेंशियल नहीं, कोई भुगतान जानकारी नहीं, कोई खाता नहीं, कोई क्लाउड सिंक नहीं, कोई एनालिटिक्स नहीं और कोई टेलीमेट्री नहीं।

पूर्ण आश्वासन केस, उत्पत्ति सत्यापन और भेद्यता रिपोर्टिंग के लिए [`SECURITY.md`](SECURITY.md) देखें।

---

## स्थिति

<!-- AUTOGEN-NOTE: Snapshot values below (1580 tests, 107 pages, 10 published packages, 4 apps) are
     manually updated. Verify with:
       pnpm test                       # tests passing
       pnpm build                      # pages built (count from Astro output)
       ls packages/ | wc -l            # workspace dirs (10 published + 1 private app-shell)
       ls apps/ | wc -l                # app count
     See docs/snapshot-checklist.md for every doc location that holds these. -->

```
v1.6.0 — Topology CRUD & 50-step Undo/Redo, Screenplay 4th vertical, Air-gapped Sidecar CLI & MCP v2
1580/1580 tests passing
107/107 pages built
10 published packages · 4 apps
```

| चरण | विवरण | स्थिति |
|---|---|---|
| 0A–0M | आरपीजी ऑथरिंग प्रमाण + मोनोरेपो निष्कर्षण (कोर, डोमेन, कैनवास, रूटिंग) | ✅ |
| 1A–1F | शाखा/अवस्था दृश्यता, तत्परता मॉडल, क्वेस्ट हैंडऑफ़, टेम्पलेट गैलरी, व्यूपोर्ट नियंत्रण | ✅ |
| 2A–2F | आरपीजी टिकाऊ प्रोजेक्ट ऑथरिंग, इनलाइन बीट संपादन, प्रगति दृढ़ता, लाइव प्रोजेक्ट हैंडऑफ़ | ✅ |
| M-0A–0D | मार्केटिंग वर्टिकल - अभियान डोमेन, लॉन्च तत्परता, महत्वपूर्ण पथ, अनुमोदन गेट, संक्षिप्त निर्यात | ✅ |
| C-0A–0D | सिनेमैटिक वर्टिकल - शॉट/कैमरा/वीएफएक्स/ऑडियो डोमेन, उत्पादन संकेत, उत्पादन संक्षिप्त निर्यात | ✅ |
| H-1A | कोर हार्डनिंग - सामान्य कनेक्शन प्रकार, डोमेन अपनी शब्दावली के मालिक हैं | ✅ |
| v1.2.0 | स्वास्थ्य हार्डनिंग - सत्यापनकर्ता नो-थ्रो, स्टोर लचीलापन, डिज़ाइन टोकन, एआरआईए लिस्टबॉक्स, एस्ट्रो + ऑडिट गेट | ✅ |
| v1.3.0–1.3.3 | 9 गोल्ड टेम्पलेट, सिनेमाई SequencePlaylist, नेस्ट/कोलैप्स, जेएसओएन स्कीमा, OpenSSF पासिंग, `fast-check` फज़ सूट, पीएनपीएम 11, सख्त `connect-src 'none'` सीएसपी, `shipcheck` गेट्स। | ✅ |
| v1.4.0 | मल्टी-वर्टिकल दृढ़ता और पोर्टेबिलिटी - `@storyboard-os/storage` IndexedDB स्टोर + `.storyboard.json` प्रोजेक्ट पैक्स + मार्केटिंग और सिनेमैटिक `/projects` | ✅ |
| v1.5.0 | निजी `@storyboard-os/app-shell` समानता, सममित रूटिंग पार्सर, Post-C4 कंपाइल एडेप्टर (गॉडोट `.tres`, मार्केटिंग सीएसवी/जेएसओएन, अनरियल सीक्वेंसर जेएसओएन), OpenSSF सिल्वर | ✅ |
| v1.6.0 | टियर-0 ग्राफ सीआरयूडी और 50-चरण पूर्ववत/फिर से करें (`TopologyToolbar`), मार्केटिंग फॉरवर्ड-डीएजी + टारजान एससीसी, पूर्ववत करने योग्य सिनेमाई रील्स, **स्क्रीनप्ले चौथा वर्टिकल** (टेबल-रीड + फाउंटेन 1.1 और फाइनल ड्राफ्ट `.fdx`), **@storyboard-os/sidecar** सीएलआई, **@storyboard-os/mcp** v2 stdio सर्वर + आधिकारिक एमसीपी रजिस्ट्री `server.json`, और ब्राउज़र **PatchReviewDrawer** + प्रोग्रेसिव एफएसए ब्रिज। | ✅ |

---

## डेमो और प्रकाशित कैटलॉग (एसएसजी)

| क्षेत्र | डेमो | टेम्पलेट |
|---|---|---|
| आरपीजी | `/storyboards/quest-01` (*द टोलहाउस लेजर*) | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| मार्केटिंग | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| सिनेमैटिक | `/sequences/demo-launch-trailer` · रील `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |
| पटकथा | `/scenes/screenplay-01` (*द हार्बर लेजर*) | `/scenes/template-three_act_feature`, `template-tv_pilot_cold_open`, `template-short_film_character_study` |

---

## दस्तावेज़

- [`docs/architecture.md`](docs/architecture.md) - पैकेज पृथक्करण, दो-प्लेन अलगाव, निर्भरता नियम, प्रोजेक्ट स्टोरेज सीमा
- [`docs/operator-playbook.md`](docs/operator-playbook.md) - रिलीज़ और एमसीपी रजिस्ट्री रनबुक, नए वर्टिकल चेकलिस्ट, IndexedDB स्टोर रिकवरी, सीएलआई/एमसीपी कमांड
- [`docs/product-brief.md`](docs/product-brief.md) - स्टोरीबोर्ड ओएस क्या है, लक्षित उपयोगकर्ता, बहाव चेतावनी, स्वीकृति गेट
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md) - आरपीजी गेम-लेखन अनुबंध, तत्परता मॉडल, हैंडऑफ़ निर्यात
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md) - मार्केटिंग अभियान-कार्यान्वयन अनुबंध, लॉन्च तत्परता, महत्वपूर्ण पथ
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md) - सिनेमैटिक प्रोडक्शन स्टोरीबोर्ड, प्रोडक्शन संकेत, कैमरा भाषा
- [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md) - टिकाऊ `v1.6.0` 11-पीआर वास्तुशिल्प ब्लूप्रिंट और ट्रैकर
- [`SECURITY.md`](SECURITY.md) - दो-प्लेन ट्रस्ट मॉडल, आश्वासन केस, उत्पत्ति और एसबीओएम सत्यापन
- [`CHANGELOG.md`](CHANGELOG.md) - रिलीज़ इतिहास
- [लैंडिंग पेज](https://mcp-tool-shop-org.github.io/storyboard-os/) · [हैंडबुक](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>
