---
sidebar: false
engineUpdateDate: '[date to be set at deployment]'
---

# What's new

## December 2026

### METASPACE engine update {#engine-update}

On {{ $frontmatter.engineUpdateDate }} we updated the annotation engine, the part of METASPACE that processes your dataset and produces annotations. The update keeps the engine on current, supported software and makes FDR estimation reproducible.

**Your existing results have not changed**, and you don't need to reprocess. If you do reprocess an older dataset, or compare it with newer ones, here is what to expect.

#### Scientific changes

- **More reproducible FDR.** To estimate FDR, METASPACE compares your annotations with decoys: implausible ions that should not be present in your sample. These are sampled at random. Before this update, reprocessing the same data could select different decoys. Now the same data always gets the same ones.
- **FDR values may differ from before.** Because decoys are now selected differently, reprocessing an older dataset can move some annotations above or below an FDR threshold.
- **MSM scores**, which measure how well the data match each molecule, stay essentially the same.

#### Before you reprocess

- **Export your results first** if you have published or shared them. Reprocessing replaces your current results, and we keep no copy. You can save them with "Export to CSV" in the annotation table.
- **Changing dataset settings** can also trigger reprocessing, with the same effect.
- **To compare datasets**, it's best to have them all processed with the same engine version, either all before or all after the update. Otherwise, some differences may come from the update and not from your samples.

#### Technical changes

The engine now runs on Python 3.14, with up-to-date scientific libraries, database and search servers. This applies to METASPACE's servers only: you don't need to change anything on your side, including your Python version if you use the Python client.

#### Citing your results

Keep citing METASPACE as before. In your methods, please also state whether your results were produced before or after {{ $frontmatter.engineUpdateDate }}, so readers know which engine version they came from. METASPACE shows when a dataset was submitted, but not when it was last processed, so contact us if you're not sure.

#### Need more detail?

If you need a detailed report on how this update affects your data, [contact us](https://metaspace2020.org/contact).

## November 2026

### ROI groups in differential analysis

ROIs can now be labelled with a group, and the differential analysis compares groups instead of single ROIs.

**Features**
- [ROI Differential Analysis](/features/spatial-pattern-analysis/roi-differential-analysis) — give ROIs a group label (for example infiltrated vs non-infiltrated tumor regions) and compare groups. Two groups give a single "first vs second" comparison; three or more groups are each compared against the rest
- A group button in the ROI panel header opens a group view where you create groups and choose each ROI's group; ROIs with no group are left out of the analysis. The panel and each group section can be collapsed
- A **Consistency** column shows how many ROIs in a group agree with the pooled result
- Groups are written to the GeoJSON export when the group view is on; importing a GeoJSON file does not restore them

### Standardized dataset metadata

The upload and edit forms now fill most biological and technical metadata fields with standard ontology terms instead of free text, and there are four new dataset filters.

**Guides**

- [Uploading a dataset](/guides/before-submission/the-upload-page) — rewritten sample information, sample preparation and MS analysis steps. Fields depend on the sample type (tissue, cell culture, plant or environmental), and organism, anatomical site, disease, instrument model and other fields are picked from ontology suggestions. The single **Condition** field is split into **Health status**, **Genetic background** and **Disease**
- Values that match no ontology term can still be typed. They are marked as pending curation and reviewed by the METASPACE team
- Datasets submitted earlier are converted to the new fields when you open them for editing, and the original record stays available to view
- [Metadata recommendations](/guides/before-submission/metadata-recommendations) — updated for the new fields, with a section on how the metadata is used for filtering

**Features**

- New dataset filters: **Disease**, **Sample type**, **Health status** and **Sex**. They match datasets whose metadata was entered in the new form
- [Python client](/features/tools-and-integrations/python-client) — `submit_dataset` and `update_dataset` take an optional `metadata_v2` argument from version 2.1.1. Existing calls are unchanged

### Waters imzML export guide

The imzML export guide now covers Waters data.

**Guides**

- [Exporting to imzML](/guides/before-submission/exporting-to-imzml) — new section for Waters, covering optional lock mass correction in HDI, an Accurate Mass Measure run in MassLynx to create an AFAMM file, and the imzML export from HDI

## October 2026

### Mean spectrum in the imzML Browser

The imzML Browser has a new **Mean spectrum** view that shows one spectrum for a whole region instead of a single pixel.

**Features**

- [Mean Spectrum](/features/imzml-browser/mean-spectrum) — combines the peaks of every pixel in a saved ROI, or in the whole dataset, onto one m/z axis and shows their mean or summed intensity. Hovering a peak shows its m/z, intensity and the number of pixels it was detected in, and clicking a peak shows its ion image
- Peaks detected in far fewer pixels than the region's strongest peaks are hidden as noise, so ROI spectra stay readable without any setting
- The spectrum can be downloaded as a CSV file

## August 2026

### Cross-dataset statistical analysis (Pro)

A new Pro feature for comparing molecular abundance across datasets is now documented, alongside a reorganized sidebar section for it.

**Features**

- [Cross-Dataset Statistical Analysis](/features/cross-dataset-comparison/cross-dataset-statistical-analysis) — builds an Experiment from regions (ROIs, segmentation clusters, or whole datasets) across multiple datasets, tagged with sample metadata, and tests differential ion abundance between conditions using a limma-based moderated statistical model — robust even with as few as 3 replicates per condition
- Existing [Multi-Dataset Comparison](/features/cross-dataset-comparison/multi-dataset-comparison) page moved from Visualization into a new **Cross-Dataset Comparison** category, alongside the new feature

**Interpretation guide**

- [Understanding Cross-Dataset Statistical Results](/guides/interpreting-results/understanding-cross-dataset-statistical-results) — explains why limma is used instead of a plain t-test or Wilcoxon test, how empirical Bayes moderation and replicate correlation work conceptually, how to read omnibus vs. pairwise results, and what each design warning means

### RMS and median normalization

The TIC normalization checkbox in the ion image viewer has been replaced by a **Normalization** dropdown offering three per-pixel methods. TIC remains the most commonly used option and the recommended starting point.

**Features**

- RMS and median normalization added alongside TIC, selectable from the normalization dropdown on the annotation page
- Normalization is also available on the multi-dataset comparison page
- Datasets processed before this release need to be reprocessed for RMS and median to become available

**Documentation**

- [Ion image visualization](/features/visualization/ion-image-visualization) updated to describe the normalization dropdown and each method

## June 2026

### Spatial pattern analysis (Pro)

Two new Pro features for spatial pattern analysis are now documented.

**Features**

- [Spatial Segmentation](/features/spatial-pattern-analysis/spatial-segmentation) — automatically partitions dataset pixels into chemically coherent tissue regions without manual ROI drawing; includes cluster markers panel, heatmap, and diagnostics
- [ROI Differential Analysis](/features/spatial-pattern-analysis/roi-differential-analysis) — identifies metabolites enriched or depleted in a selected ROI vs. all other regions, using log₂ fold change and AUC as effect-size metrics

**Interpretation guides**

- [Understanding Spatial Segmentation](/guides/interpreting-results/understanding-spatial-segmentation) — explains BIC-based cluster selection, confidence scores, and how to read the diagnostics panel
- [Understanding Differential Analysis](/guides/interpreting-results/understanding-differential-analysis) — explains the ranked results table, LogFC × AUC plot, and heatmap; covers why p-values are omitted in favor of AUC

## May 2026

### Stable-isotope labeling in custom databases

**Features**

- [Custom Databases](/features/tools-and-integrations/custom-databases#isotope-labeled-compounds) — custom databases now support stable-isotope labeled compounds; encode labeled atoms with pseudo-element symbols (`Cx`, `Nx`, `Hx`, `Ox`, `Sx`) directly in the `formula` column for ¹³C, ¹⁵N, ²H, ¹⁸O, and ³⁴S tracing experiments

## April 2026

### Documentation site launch

This is the first release of the METASPACE documentation site. It covers the core platform features, interpretation guides, and submission workflows.

**Getting started**

- Overview of the platform and a typical METASPACE workflow
- Dataset organization with groups, members, and projects

**Features**

- Ion image visualization, multi-channel viewer, and optical image overlay
- Multi-dataset comparison
- ROI selection for spatial pattern analysis
- Sharing and publishing datasets and projects
- Custom databases, METASPACE Converter, Detectability App, and Python Client
- imzML Browser: spectral visualization and reference peak normalization

**Interpretation guides**

- Understanding the annotation page, MSM scoring, and FDR
- Off-sample filtering
- Colocalization

**Submission guides**

- Exporting data to imzML format
- The upload page walkthrough
- Metadata recommendations
