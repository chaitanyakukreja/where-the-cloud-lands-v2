# Where the Cloud Lands — data release v1.0.0 (2026-12-10)

Open tables behind https://chaitanyakukreja.github.io/where-the-cloud-lands-v2/. Each row names its public source; missing values stay empty with the reason.

| Table | Rows | What one row is |
|---|---|---|
| `sites` | 483 | One row per data center site found in open data (OpenStreetMap, Overture Maps, EPA ECHO), matched within 150 m. |
| `site_measurements` | 24,633 | What surrounds each site: land cover by year, grid distances, power plants, Census, schools, watershed. One row per site, measure and year. |
| `decisions` | 20 | Public votes and recommendations on data center applications, coded from official minutes, each with an exact quote. |
| `decision_site` | 14 | Links between decisions and sites, with how each link was made and how sure it is. |
| `commitments` | 22 | Promises (proffers and conditions) made by applicants in approved cases, each with an exact quote and page. |
| `public_voice` | 22 | How many people spoke or wrote for or against, and their themes, per decision. Counts only; no names of members of the public. |
| `policies` | 8 | County data center policies (plan and zoning amendments, pauses), each with an exact quote. |

Files: each table as Parquet (fast, typed) and CSV (opens in Excel). `datapackage.json` lists every column with its
type and meaning. `SHA256SUMS.txt` holds a fingerprint of every file, so you can check your copy is complete.

## Join keys
- `site_id` joins `sites`, `site_measurements` and `decision_site`.
- `decision_id` joins `decisions`, `decision_site`, `commitments` and `public_voice`.
- IDs never change between releases.

## Query without downloading (DuckDB)
```sql
SELECT site_name, place_name, site_confidence
FROM 'https://chaitanyakukreja.github.io/where-the-cloud-lands-v2/data/release/v1.0.0/sites.parquet'
WHERE state = 'VA' LIMIT 10;
```

## Read this before using
- **Not public anywhere, so not here:** electricity use, water use and data center type of individual sites.
- **AI-coded rows are drafts:** `verification_status = unverified` until a person checks them; every one quotes its PDF.
- **Proxies:** land cover, hard surface, distance to grid are stand-ins, not direct measures of impact.
- **No names of members of the public** are stored; public comments are counts only.

## Licence and attribution
Contains information from OpenStreetMap © OpenStreetMap contributors, available under the Open Database License (ODbL 1.0);
content derived from it is shared under the same licence. Also uses Overture Maps, U.S. federal data (EPA, USGS, Census,
EIA, NCES) and Loudoun County public records. A licence for the project's own coded tables has not yet been chosen;
until then, please cite the project and the source of each row.

## Cite
Chaitanya. (2026). *Where the Cloud Lands* (Version 1.0.0) [Data set]. NYU CUSP. https://chaitanyakukreja.github.io/where-the-cloud-lands-v2/data.html
