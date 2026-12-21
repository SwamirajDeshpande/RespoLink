# ResponLink – Research Methodology for the Literature Review

## 1. Type of review

This is a **structured literature review**, not a systematic review:

- It followed a documented search, a set of eligibility criteria and a fixed extraction template (the fields in `literature-review.md`).
- It did **not** follow PRISMA 2020. There was no registered protocol, no dual independent screening and no formal risk-of-bias assessment.
- The searches were deliberately narrow and limited in number, to suit a college mini-project.

The counts below are exactly what the reviewer looked at during this exercise. They are not estimates of the size of the field.

**Purpose:**

- verify the eight starter papers supplied with the project brief;
- add a small number of recent (2022–2026) peer-reviewed studies on emergency vehicle routing, shortest paths under traffic, EMS dispatch, hospital destination selection and real-time tracking;
- derive a defensible research gap (`research-gap.md`) and compare ResponLink with existing solutions (`existing-solutions-comparison.md`).

**Period searched:** publications dated 1 January 2022 to 31 December 2026. Two foundational references fall outside this window by design: Dijkstra (1959) and the OpenStreetMap ODbL licence page.

**Date of searches:** December 2026.

---

## 2. Sources actually used

| Source | How it was used |
|---|---|
| **Crossref REST API** (`api.crossref.org`) | (a) DOI look-ups to verify metadata for the 8 starter papers, Dijkstra (1959) and every additional paper; (b) ten keyword searches (§3); (c) retrieving abstracts where Crossref stores them (the MDPI and PLOS papers, Huang et al., Sabnis). |
| **OpenAlex API** (`api.openalex.org`) | Retrieving abstracts not held by Crossref: Tluli et al.; Vijaya Lakshmi et al.; Heidarieh Kohan et al.; Rahmani et al.; Sutherland & Chakrabortty; Balaban et al. Also checking open-access status. Some requests were refused by rate limiting (HTTP 429). |
| **Semantic Scholar API** | One look-up, for Essus et al. It returned metadata but no abstract. |
| **Europe PMC REST API** | One look-up by DOI, for Essus et al. It returned 0 hits. |
| **Publisher websites** | Full text read from: MDPI (Hao et al.; Alamri), Springer/BMC (Xu et al.; Almalki et al.; Heidarieh Kohan et al.), IEEE Xplore (Tluli et al.), Atlantis Press (Vijaya Lakshmi et al.), Nature/Scientific Reports (Azarnoush & Nemati; Alruwaili et al.), PLOS (Luan & Jiang), and the Bharati Vidyapeeth institutional site (Sabnis). ScienceDirect (Elsevier) and SSRN refused automated access. |
| **Web search** | Four searches: (1) the exact title and authors of Essus et al., to find an abstract (unsuccessful); (2) official sources on ERSS-112; (3) official sources on the ABDM Health Facility Registry; (4) sources on Maharashtra 108 / MEMS. |
| **Official, product and documentation pages** | PIB releases, EMRI GHS, RED.Health, Google Maps Help, Waze Help, Mapbox documentation and the OpenStreetMap copyright page. These were used only in `existing-solutions-comparison.md` and for the ODbL reference. |
| **Backward citation** | One paper, Sutherland & Chakrabortty (2023), was identified from the reference list of Heidarieh Kohan et al. (2026) and then verified through Crossref. |

**Not searched:** Scopus, Web of Science, PubMed, IEEE Xplore keyword search, ACM Digital Library and Google Scholar. These subscription or interactive interfaces were not used, which is a major limitation (§7).

---

## 3. Search strings actually used

All ten keyword searches used the Crossref works endpoint with these settings:

- `query.bibliographic=<phrase>`
- `filter=from-pub-date:2022-01-01,until-pub-date:2026-12-31,type:journal-article`
- `rows=15` (`rows=8` for query 10)
- Crossref's default relevance ranking. Only the top-ranked records returned were screened.

| # | Search phrase (verbatim) | Records screened (titles) |
|---|---|---|
| 1 | `ambulance routing Dijkstra traffic` | 15 |
| 2 | `emergency vehicle routing real-time traffic shortest path` | 15 |
| 3 | `hospital destination selection ambulance` | 15 |
| 4 | `ambulance dispatch real-time tracking GPS` | 15 |
| 5 | `emergency medical services India ambulance response time` | 15 |
| 6 | `OpenStreetMap ambulance travel time accessibility` | 15 |
| 7 | `ambulance hospital selection bed availability decision support` | 15 |
| 8 | `emergency services coordination platform multi-agency real-time` | 15 |
| 9 | `ambulance travel time estimation machine learning` | 15 |
| 10 | `Maharashtra Emergency Medical Services 108 public private partnership` | 8 |
| | **Total title records screened** | **143 (134 unique DOIs)** |

Notes on the search process:

- Crossref reports very large `total-results` values for these queries, from tens of thousands to over a million, because it matches any term. These totals reflect loose term matching, not relevant literature, so they are **not** reported as "records identified".
- The first execution of queries 1–9 stopped partway because of a console character-encoding error. All nine were then re-run in full. The counts above come from the complete re-run only.
- The `type:journal-article` filter excludes conference proceedings and book chapters. The starter paper by Vijaya Lakshmi et al. (a proceedings chapter) was therefore included through the starter list, not through the search.

Web-search phrases used, all for verification or context, not for selecting literature:

1. `Essus De La Fuente Venkitasubramanian "Real-time optimization for relocation and dispatching" EMS ride-hailing abstract`
2. `Emergency Response Support System ERSS 112 PIB Ministry of Home Affairs police fire health single number states`
3. `Health Facility Registry HFR ABDM verification facility registration "Health Facility Registry"`
4. `Maharashtra Emergency Medical Services 108 MEMS official site ambulance GPS`

---

## 4. Eligibility criteria

**Inclusion:**

1. Published from 2022 to 2026. Foundational references are exempt.
2. A peer-reviewed journal article or peer-reviewed conference proceedings paper, from an identifiable publisher (for example IEEE, Springer/BMC/Nature, Elsevier, MDPI, PLOS, Atlantis Press) or a national journal with a registered DOI.
3. Addresses at least one of: emergency vehicle or ambulance routing; shortest paths with travel time or traffic; EMS dispatch or assignment; hospital destination or capability-aware selection; real-time tracking or coordination in emergency or health logistics.
4. Metadata verifiable through a resolving DOI.
5. At least the abstract retrievable. The single exception is the starter paper by Essus et al., which is retained as **secondary only** and clearly labelled.

**Exclusion:**

1. Not about emergency or health logistics. Examples among the screened titles: EV charging routing, UAV traffic, transit accessibility, tourism, decision-support papers in unrelated domains.
2. Venues whose peer-review status could not be readily established, or that appeared to be student-project or bulk-publication outlets. Examples among the screened titles: several IRJMETS, IJRASET, IJSREM and IRE Journals items. These were excluded without reading, which is a judgement call and is listed as a limitation.
3. Studies whose topic overlapped only tangentially, for example flood-specific accessibility or racial-equity analysis of diversion policy.
4. Studies whose content could not be read at all, beyond metadata, in the time available.

---

## 5. Screening and selection (what was actually done)

### 5.1 Starter papers (n = 8)

All 8 DOIs resolved, and their Crossref metadata matched the supplied titles. For the content source of each, see `literature-review.md`. All 8 are retained: 7 with full text read, and 1 (Essus et al.) secondary only.

### 5.2 Keyword searches (143 titles; 134 unique DOIs)

The reviewer screened titles and venues. Records flagged as potentially relevant during title screening, listed in full so the count can be checked:

1. Luan & Jiang 2024 (PLOS ONE) – **included**
2. Alruwaili et al. 2025 (Scientific Reports) – **included**
3. Azarnoush & Nemati 2026 (Scientific Reports) – **included**
4. Rahmani et al. 2026 (Heliyon) – **included** (abstract only)
5. Huang et al. 2024 (Sensors) – **included** (abstract only)
6. Balaban et al. 2025 (J. Control Eng. Appl. Informatics) – **included** (abstract only)
7. Sabnis 2022 (Bharati Vidyapeeth Medical Journal) – **included**
8. Heidarieh Kohan et al. 2026 – already a starter paper (duplicate)
9. Mahdiraji et al. 2024 (Procedia Computer Science) – excluded: abstract and full text not retrievable (HTTP 403 and rate limit)
10. Shetab-Boushehri et al. 2022 (Healthcare Analytics) – not pursued: location-allocation focus; time constraint
11. Zidi et al. 2025 (dynamic ambulance routing, K-Means++/SPEA2) – not pursued: venue not established during screening
12. Chavan et al. 2024 (location-based ambulance booking/tracking) – not pursued: venue not established during screening
13. Abid et al. 2024 (Procedia CS, ambulance travel-time estimation) – not pursued: time constraint
14. Zhao et al. 2025 (ISCRAM, Google Maps vs ML travel time) – not pursued: time constraint
15. Huang et al. 2026 (Computers & Industrial Engineering, multi-state travel time) – not pursued: time constraint
16. Hajiali et al. 2022 (Decision Support Systems, relocation DSS) – not pursued: relocation focus
17. "K-SHIELD" 2026 – excluded: the venue's subject area did not match the topic
18. Hanchate et al. 2022 (BMC HSR, ambulance diversion and race/ethnicity) – excluded: policy and equity focus
19. Touloumidis et al. 2026 and Lupa et al. 2026 (flood-related ambulance access) – excluded: disaster-specific

That is **20 records flagged** (item 19 covers two papers), of which **7 were included** and 1 was a duplicate of a starter paper.

### 5.3 Backward citation (n = 1)

Sutherland & Chakrabortty (2023) was **included** (abstract only).

### 5.4 Final set

- 8 starter papers;
- 8 additional peer-reviewed papers (7 from the searches and 1 from backward citation);
- 2 foundational references;
- 11 web or official documents, used for the existing-solutions comparison only.

---

## 6. Data extraction and gap derivation

**Extraction.** For each included paper the same fields were completed: title, authors, year, venue, DOI, research problem, methodology, algorithms, dataset or environment, main findings, limitations and relevance to ResponLink. Each entry records whether it was based on the full text, the abstract only, or a secondary description. Statements based only on an abstract are marked *(from abstract)*.

**How the texts were read:**

- **PDFs:** where a PDF could be downloaded (Xu et al.; Almalki et al.; Tluli et al.; Vijaya Lakshmi et al.; Azarnoush & Nemati; Alruwaili et al.; Sabnis), text was extracted with `pdftotext`. The abstract, methods, results, limitations and conclusions were then read directly, with keyword searches used to locate details.
- **HTML only:** for Heidarieh Kohan et al. (2026), the HTML was downloaded and its text extracted and read.
- **Automated web-fetch tool:** for Hao et al., Alamri, and Luan & Jiang, the details come from an automated tool that extracts and summarises the publisher's HTML page. They were **not** cross-checked line by line against the PDF. Equations rendered as images could not be read.

**Gap derivation:**

1. The ten gap dimensions specified in the project brief were used as a fixed coding frame.
2. For each dimension, the reviewer recorded:
   (a) what the included studies actually do, citing the evidence;
   (b) the authors' own stated limitations and future work, especially in Heidarieh Kohan et al. (2026), Azarnoush & Nemati (2026), Xu et al. (2024), Hao et al. (2024) and Vijaya Lakshmi et al. (2023);
   (c) what remains insufficiently integrated or validated.
3. The most recent systematic review (Heidarieh Kohan et al., 2026) was given the most weight, because it is the broadest and most current evidence synthesis. Its quantitative findings are cited directly: 78 studies; 7.7% with documented live use; 12.8% with substantive validation.
4. The gap was deliberately framed as an **implementation-and-evaluation gap**: integration of known techniques into a runnable, multi-organisation workflow demonstrated in real time at prototype scale. **No novelty or "first-of-its-kind" claim is made.**
5. Dimensions where ResponLink does **not** close the gap, such as underserved settings and dynamic real traffic, are stated explicitly.

---

## 7. Limitations of this review

1. **It is not systematic.** There was a single reviewer, no protocol registration, no PRISMA flow and no risk-of-bias tool.
2. **Narrow search.** Crossref keyword search with relevance ranking was used, and only the top 15 records per query were screened. Major indexing databases (Scopus, Web of Science, PubMed, IEEE Xplore search, Google Scholar) were not searched directly. Relevant studies have very likely been missed.
3. **Journal-only filter.** The Crossref filter excluded conference papers, which are important in computing and intelligent transportation systems.
4. **Title-only screening** for most records, with venue-based exclusions that involve judgement.
5. **Partial reading.** Four included papers were assessed from abstracts only, and one (Essus et al.) only through a secondary description. Several full texts were read selectively, not in their entirety.
6. **Tool-mediated extraction.** Three papers were summarised from an automated HTML extraction. The numeric details reported for them should be re-checked against the PDF before they are quoted in the final report.
7. **Access barriers.** Elsevier and SSRN blocked automated access, and OpenAlex rate-limited some requests. This biases the review toward open-access publications.
8. **Recency.** One key source, Heidarieh Kohan et al. (2026), was published two days before this review was compiled and had no volume or article number yet. Its citation details should be updated before submission.
9. **Language and region.** Only English-language sources were considered. Indian-context evidence is thin: one review by Indian authors and one descriptive Maharashtra paper.
10. **Product information.** The existing-solutions comparison relies on public documentation and press releases. Undocumented features are recorded as "not verified", not as absent.
