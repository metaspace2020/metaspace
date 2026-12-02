---
engineUpdateDate: '[date to be set at deployment]'
---

# Reprocessing a dataset annotated before the engine update

On {{ $frontmatter.engineUpdateDate }}, the METASPACE engine received a major update: the annotation
engine moved to a new software environment. If you reprocess a dataset that was annotated before that
date, its results can come out different, mostly in their FDR values. This page explains what can
change, by how much, and what it means for your results.

## The short answer

- **Your existing results have not changed.** The stored annotations, MSM scores, FDR values and ion
  images stay exactly as they were computed; they change only if a dataset is reprocessed.
- **Scores do not change, or by a tiny amount.** MSM scores did not change in any dataset we compared.
  With Original MSM, no score changed; with METASPACE-ML, two component values (such as ρ spatial)
  differ in the fifth decimal place or beyond.
- **FDR values can change, sometimes for many annotations.** Part of the update changes how decoy ions
  are drawn for FDR estimation (see below). In our tests, reprocessing changed no FDR value in some
  datasets and, with METASPACE-ML, nearly every FDR value in others, by at most 3.75 percentage points.
  With Original MSM and HMDB, 72 of 840 annotations moved to another FDR level, and the number at
  FDR ≤ 10 % went from 51 to 97. With METASPACE-ML on a small test file (effect of the decoy change
  alone), all 81 FDR values changed and 21 of 81 annotations no longer passed FDR ≤ 5 % (from 76 to 55
  in the annotation table). Annotations moved in both directions, sometimes within the same dataset.
- **Reprocessing replaces the current results.** They are deleted when the new run starts, and
  METASPACE keeps no copy. If you have used them in a paper, export them first.
- **You do not need to reprocess because of this update.**

## What was updated

- **The software the engine runs on.** Python moved from version 3.8 to 3.14, and the numerical
  libraries used for annotation moved to current versions (for example NumPy 1.19 to 2.5, pandas 1.2
  to 2.3, SciPy 1.6 to 1.18, and CatBoost, which runs METASPACE-ML, 1.0 to 1.2). The database and search
  servers were updated as well. None of this was meant to change results; on our test datasets it
  changed scores only by tiny numerical differences (below).
- **One deliberate change: how decoys are drawn.** For each molecular formula, METASPACE draws a random
  sample of implausible adducts to use as decoys when it estimates the FDR. Before the update, which
  decoys a formula received depended on the order in which the database happened to list the formulas,
  and that order could change between runs for reasons unrelated to your data. In one test with the
  old way of drawing, the same software on the same data gave a different FDR for 605 of 612
  annotations, only because the formulas came back in a different order. The engine now sorts the
  formulas before it draws the decoys, so the same data always gets the same decoys.

Apart from the decoy draw, no deliberate change was made to how ions are scored or how the FDR is
estimated. The old and the new FDR values therefore come from the same procedure applied to a possibly
different random sample of decoys. Our tests do not show that either value is closer to the truth; how
much weight to give an annotation that sits near your FDR threshold remains your judgment.

## What can change if you reprocess

### FDR values and levels

With **Original MSM (v1)**, FDR is always one of the levels 5, 10, 20, 50 %, so a change moves an
annotation to another level. With **METASPACE-ML**, FDR is continuous, so a change moves an annotation
to another level only when its value is close to a level boundary. Annotations whose FDR reaches 100 %
are normally not stored (with Original MSM: everything above 50 %), so a reprocess can also add or
remove annotations at that edge. None of our test datasets gained or lost an annotation; that is what
they showed, not a guarantee for yours.

### Scores: tiny numerical differences with METASPACE-ML

With METASPACE-ML, two values differ very slightly under the new software environment:

- the **spatial isotope** score (shown as ρ spatial, to three decimals), by at most 3.3647 × 10⁻⁵, a
  change in the fifth decimal place; rarely, the last shown digit can change;
- the **m/z error (rel)**, by at most 4.54748 × 10⁻¹³ (in m/z), far below anything an instrument can
  measure.

In the datasets we compared, they changed no annotation's MSM score or FDR. With Original MSM (v1),
every score and m/z error was identical. We measured them on a test installation; production runs on
different computing hardware, where they may come out slightly differently.

## What we measured

The main test dataset is a MALDI-FTICR dataset (positive mode, adducts +H, +Na, +K) of untreated spheroids
of an immortalised human colon cell line ("Spheroid" in the table). It was annotated against two
databases, HMDB (version 4) and CoreMetabolome (version 3), each with Original MSM and with METASPACE-ML
(Animal model): four combinations. We also annotated one very small test file (8 pixels) with each
analysis version, and reprocessed one real dataset (below). These three datasets show what can happen,
not what will happen to yours: the effect depends on the dataset, the database, and the order in which
the database happened to list the formulas when your dataset was first annotated, which is not
shown in the application.

In every comparison, the same annotations were found before and after. "Before" means the software in
use before the update; "after" means the updated software, including the new decoy draw. The last row
shows the decoy change alone (updated software before and after it). Where the annotation table and the
dataset counts differ (see Details), both are given.

| Test                                                        | Annotations | MSM and its components                                                                                                           | FDR values that changed                         | Annotations that changed FDR level         | Annotations at FDR ≤ 10 %, before → after                |
| ----------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------ | -------------------------------------------------------- |
| Spheroid, CoreMetabolome, Original MSM                      | 603         | identical                                                                                                                        | 0                                               | 0                                          | 184 → 184                                                |
| Spheroid, CoreMetabolome, METASPACE-ML                      | 612         | MSM identical; spatial isotope differs on all 612, by at most 1.54197 × 10⁻⁵; m/z error (rel) on 470, by at most 4.42571 × 10⁻¹³ | 0                                               | 0                                          | 183 → 183 (annotation table); 198 → 198 (dataset counts) |
| Spheroid, HMDB, Original MSM                                | 840         | identical                                                                                                                        | 72                                              | 72                                         | 51 → 97                                                  |
| Spheroid, HMDB, METASPACE-ML                                | 857         | MSM identical; spatial isotope differs on all 857, by at most 3.3647 × 10⁻⁵; m/z error (rel) on 632, by at most 4.54748 × 10⁻¹³  | 853, by at most 0.0375 (3.75 percentage points) | 27 (annotation table); 54 (dataset counts) | 27 → 27 (annotation table); 42 → 39 (dataset counts)     |
| Small test file (8 pixels), CoreMetabolome, Original MSM    | 84          | identical                                                                                                                        | 0                                               | 0                                          | 84 → 84                                                  |
| Small test file (8 pixels), METASPACE-ML, decoy change only | 81          | identical                                                                                                                        | 81, by at most 0.0173 (1.73 percentage points)  | 21                                         | 81 → 81                                                  |

We also reprocessed one real dataset of 2,500 pixels (CoreMetabolome, Original MSM, 30 annotations) that
had been annotated before the update. All 30 annotations, their MSM scores, every score component and the
ion images came out identical. All 30 annotations were at 5 % FDR before and after, so this dataset cannot
tell whether FDR would have changed.

**What we did not measure.** We did not compare the METASPACE-ML Plant model or other scoring models,
other databases (including custom databases), neutral losses or chemical modifications, or the results
computed after annotation, such as colocalization, off-sample classification, enrichment and
segmentation.

### Details

**Two places count annotations per FDR level.** The FDR filter in the annotation table and the
annotation counts shown in the dataset list and on the dataset's overview page round FDR values slightly
differently. For Original MSM results the two always agree; for METASPACE-ML results a value near a level
boundary can be counted at one level in the annotation table and at the next level in the dataset counts.

**How the annotations moved:**

- **Spheroid, HMDB, Original MSM:** 46 moved from 20 % to 10 % and 7 from 10 % to 5 %; 10 moved from
  20 % to 50 % and 9 from 50 % to 20 %. No annotation dropped out of FDR ≤ 10 %. The same in both places.
- **Spheroid, HMDB, METASPACE-ML, annotation table:** 2 moved from 10 % to 5 % and 25 from 50 % to
  20 %, all to a stricter level.
- **Spheroid, HMDB, METASPACE-ML, dataset counts:** 2 moved from 10 % to 5 %, 3 from 10 % to 20 %, 26
  from 20 % to 50 % and 23 from 50 % to 20 %. So 3 annotations no longer counted at FDR ≤ 10 %.
- **Small test file, METASPACE-ML:** 21 of 81 annotations no longer passed FDR ≤ 5 % (all still pass
  10 %); nothing moved at 10, 20 or 50 %. The same in both places.
- **Spheroid, CoreMetabolome:** no FDR changes. In these runs the formulas already reached the decoy
  draw in sorted order, so the new draw gave the same decoys.

## Should I reprocess?

You do not need to. Consider reprocessing when you compare datasets annotated before the update with
datasets annotated after it, especially by counting annotations at an FDR level. As with analysis
versions, comparisons are most consistent when all datasets were processed the same way. If you edit
settings that require reprocessing, the same notice appears.

**Before you reprocess a dataset whose results you have published or shared, export them** with
"Export to CSV" in the annotation table, and keep the file with your paper's data. The export follows
the table's current filters, so first set the FDR and database filters to what you need, and export each
database you used. It holds the annotation list, not the ion images, and records the date it was
generated and the page it came from.

If you reprocess through the Python client or the API, no notice is shown, but the same changes apply.

## How to cite results obtained before the update

Keep citing METASPACE as before: the MSM paper
([Palmer et al., 2017, Nature Methods](https://www.nature.com/articles/nmeth.4072)), and the
[METASPACE-ML paper](https://www.nature.com/articles/s41467-024-52213-9) if you used METASPACE-ML, with
a reference to [https://metaspace2020.org](https://metaspace2020.org). See also
[our methods and related publications](https://metaspace2020.org/publications#ours).

In addition, say whether your results were produced before or after the update. The application does
not currently show when a dataset was last processed; it shows the date the dataset was submitted. Use
what you know:

- **Results you obtained or exported before {{ $frontmatter.engineUpdateDate }}** were produced before
  the update.
- **Results you obtained later from a dataset submitted before that date** are still the pre-update
  results if the dataset has not been reprocessed since: not by you, not by a collaborator with edit
  rights, not by the METASPACE team, and not by an edit of its settings that required reprocessing.

For both cases, for example in the methods section:

> Annotations were obtained with METASPACE (https://metaspace2020.org); the dataset was annotated with
> the engine in use before the update of {{ $frontmatter.engineUpdateDate }}.

For a dataset submitted or reprocessed after the update:

> Annotations were obtained with METASPACE (https://metaspace2020.org) after the engine update of
> {{ $frontmatter.engineUpdateDate }}.

If you cannot tell which case applies, contact us with the dataset's address (below).

## Questions

If you have questions about your results, write to
[contact@metaspace2020.org](mailto:contact@metaspace2020.org) or ask in the
[METASPACE discussions](https://github.com/metaspace2020/metaspace/discussions/categories/q-a).
