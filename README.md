# Protein Voices

**What does a protein sound like?**

Protein Voices is an interactive exploration of the musical possibilities of mass spectrometry data. The idea is to let the molecular composition of a sample influence both the melody and the sound of the instrument itself. Each spectrum becomes the starting material for a distinct piece of music.

This is a form of **data sonification**, which means translating numerical information into sound. It combines a physical model of ion motion in an Orbitrap with elements of musical composition. The aim is not just to hear a spectrum, but to listen to its particular molecular diversity in a musical form.

## Listen

The application runs entirely in a browser and does not require installation, proprietary mass spectrometry software or a server.

1. Open `index.html` in a modern browser, or access the published GitHub Pages website.
2. Select a molecule or upload your own spectrum.
3. Choose Tranquil piano, Melodic jazz or Blues.
4. Press Play. The music is synthesized on demand, so allow a moment for it to be generated.
5. You can pause, move through the piece, adjust the volume or save the composition as a stereo WAV audio file.

The mass spectrum highlights the data points from which the melody is derived as the music plays. Hover over the spectrum to see the mass divided by charge (m/z), relative intensity, modeled ion frequency and assigned musical note. The animated waves represent the generated audio, not the motion of the ions or an experimental transient. The smaller waveform shows the audio amplitude over the duration of the entire piece.

## Two ways of exploring mass spectrometry data

### Native mass spectrometry

Native MS measures intact proteins and protein assemblies under conditions intended to preserve their native structure and interactions. The detector records a signal from ions with different masses and charges. The resulting spectrum contains information about protein assemblies, charge states, and molecular variations called proteoforms.

For example, the lactoferrin spectrum captures the molecular diversity of this protein in human milk. Lactoferrin binds iron and contributes to immune defense and infant development. Within a single drop of milk, many versions of the protein coexist, varying in their attached sugars (glycans) and iron content. These differences contribute to its functional versatility.

The native examples in this application use experimental m/z versus intensity data, not deconvoluted molecular mass spectra.

### Peptide MS/MS

In a typical bottom up proteomics experiment, proteins are digested into peptides. Tandem mass spectrometry (MS/MS) fragments selected peptide ions so that their sequence can be investigated from the resulting fragment masses.

The peptide option in Protein Voices starts with an amino acid sequence. It calculates theoretical singly charged b and y ions, which are fragments extending from the amino and carboxyl ends of the peptide, respectively. Their m/z values are calculated from monoisotopic amino acid residue masses. Fragment intensities are simulated using a reproducible, illustrative weighting based on fragment length; they are not experimental intensities or predictions of fragmentation efficiency.

The three included human peptide hormones use the mature peptide sequences in UniProtKB:

| Hormone              | Mature sequence                 | UniProtKB                                                | Residues of precursor |
| :------------------- | :------------------------------ | :------------------------------------------------------- | :-------------------- |
| Oxytocin             | `CYIQNCPLG`                     | [P01178](https://www.uniprot.org/uniprotkb/P01178/entry) | 20 to 28              |
| Arginine vasopressin | `CYFQNCPRG`                     | [P01185](https://www.uniprot.org/uniprotkb/P01185/entry) | 20 to 28              |
| Glucagon             | `HSQGTFTSDYSKYLDSRRAQDFVQWLMNT` | [P01275](https://www.uniprot.org/uniprotkb/P01275/entry) | 53 to 81              |

**Important:** Oxytocin and vasopressin naturally contain a disulfide bond between their first and sixth residues and an amidated C terminus. The current simulator treats sequences as linear and unmodified, so it does not model these structural features. Custom peptide sequences of 2 to 100 standard amino acids are also supported.

## Upload your own data

Save or download your mass spectrum as a CSV file on your computer. Select **Upload peak list** in the molecule menu and choose the local file. The application reads it directly in your browser. The file is not sent to a server.

Use two columns with the following headers, literally `m/z` and `Intensity`, separated by a comma. Below them, place one pair of numerical values per row. Use a decimal point rather than a decimal comma. Do not provide neutral molecular masses in place of m/z values.

```csv
m/z,Intensity
3900.53,27.5
3922.20,102.9
4006.82,13413.3
4217.71,25000
```

These values are merely an example of the required format.

### Preparing the spectrum

The application does not currently perform automated peak picking or spectral complexity reduction. Export a centroided spectrum, or identify the local intensity maxima in a profile spectrum beforehand. A centroided spectrum represents each detected peak with a single position and intensity rather than a series of sampled points across its shape.

**For uploaded spectra, please keep the file below 5,000 data rows.** This is the recommended practical limit to reduce computational load and avoid producing a noisy, overly complex musical representation. The current code technically accepts up to 25,000 positive points; the larger HTRA1 profiles included as examples are deliberate exceptions. The software removes zero intensity rows and merges exactly duplicate m/z values, but does not detect or remove noisy peaks automatically. The 5,000 row guidance is not an enforced upload limit.

Keep the regions of interest, preserve the original intensities and m/z values of selected peaks, and avoid arbitrary filtering that could erase real spectral features. For comparative sonification, it is especially important that spectra have been acquired and processed consistently.

## How is the music obtained?

Two related operations take place: the spectrum defines the instrument's particular sound, and its individual spectral features determine the melody, rhythm and harmony.

### 1. From mass spectrum to modeled ion frequencies

An Orbitrap measures the oscillations of ions along its central electrode. The oscillation frequency depends on the ion's mass divided by its charge. In an idealized Orbitrap model:

$$\omega = \sqrt{\frac{K}{m/z}}$$

Angular frequency ($\omega$) describes how quickly an oscillation progresses, in radians per second. Ordinary frequency ($f$), measured in hertz (Hz), counts complete oscillations per second:

$$f = \frac{\omega}{2\pi} = \frac{1}{2\pi}\sqrt{\frac{K}{m/z}}$$

The program uses an illustrative constant $K=10^{15}$ with numerical m/z values in Thomson. This constant sets the frequency scale; it is not an instrument specific calibration. Lower m/z values correspond to higher modeled frequencies, and higher m/z values to lower frequencies. These modeled frequencies are generally far outside the useful range for music.

### 2. Establishing a musical root and assigning notes

A musical note has a pitch, which is the perception of how high or low a sound is. Middle C, also known as C4, has a frequency of approximately 261.63 Hz. An octave is a doubling or halving of frequency. Notes separated by an octave have the same letter name: C3, C4 and C5 are all C, but they sound progressively higher.

The strongest spectral point establishes the **root**, or central note of the piece. Its modeled frequency is converted to the closest note in the standard twelve note, equal temperament system used by modern pianos. The program uses MIDI note numbers to represent pitches, where A4 (440 Hz) is note 69 and C4 is note 60.

The root is moved into octave 4 while retaining its note name. Each remaining point is mapped relative to the strongest point using its modeled frequency. A smooth logarithmic mapping expands nearby frequencies and compresses very distant ones, keeping pitches within a playable range (MIDI 40 to 84).

More precisely:

$$M_i = \operatorname{round}\left[T+18\frac{2}{\pi}\arctan\left(\frac{\log_2(f_i/f_*)}{0.055}\right)\right]$$

Here $T$ is the MIDI number of the root in octave 4, and $f_*$ is the modeled frequency of the strongest spectral point. The result is bounded to the MIDI range above. This is a deliberately artistic mapping, not a physical conversion of ultrasonic frequencies into audible ones.

The relationship is monotonic: a point at higher m/z cannot receive a higher pitch than one at lower m/z. Very similar frequencies can map to the same note. Once assigned, each data point retains its musical pitch throughout the composition, irrespective of the selected style.

### 3. Creating an instrument from the whole spectrum

Two instruments can play the same note and sound completely different. This characteristic quality of a sound is called its **timbre**, or tone color. A piano and a flute, for instance, have different timbres even when playing middle C.

An instrument's sound can be described as a combination of sinusoidal waves. A sine wave is a simple, smooth oscillation with a single frequency. The **fundamental frequency** establishes the perceived pitch. **Harmonics** are waves at integer multiples of the fundamental frequency. For example, a 100 Hz fundamental has harmonics at 200 Hz, 300 Hz and so on. Combining these waves is called **additive synthesis**.

Protein Voices uses all positive spectral points to construct a harmonic instrument. Each point contributes according to the square root of its relative intensity and its frequency separation from the dominant ion. The separation is projected onto a bounded range of harmonic indices; contributions between two harmonics are split proportionally. Higher harmonics are attenuated to produce a softer sound. Each protein therefore generates its own combination of harmonic amplitudes.

A **wavetable** stores one complete cycle of this combined waveform. Repeating the cycle faster or slower plays the same molecular instrument at different notes. This differs from preserving the original physical frequencies: the harmonic projection rearranges their relationships to make the resulting instrument tonal and playable.

During every note, the sound gradually builds, evolves and fades. The initial rise is called the attack, the subsequent attenuation is the decay, and the fade after the note ends is the release. Brighter harmonics are reduced as notes decay, creating a more piano like articulation. A subtle simulated room reverberation adds depth. The instrument is synthesized from the spectrum, including its bass and higher notes; no prerecorded piano samples are used.

Special thanks to Martin Krzywinski for coming up with this brilliant idea.

### 4. Finding a scale and a melody

A **scale** is a collection of notes that work together in a musical context. Major and minor scales provide different musical colors. Other collections include Dorian and Mixolydian modes, pentatonic scales containing five notes per octave, and blues scales with characteristic additional notes.

The selected style limits which scales are considered. For each candidate scale, the program examines how much of the spectrum's intensity falls on notes belonging to that scale. It favors the scale that best represents the spectral intensity while retaining several supported notes where possible.

Data points mapped to the same note are grouped together. Their combined intensity and the intensity of the strongest point in the group determine their prominence. Prominent and separated groups form musical landmarks. The algorithm explores surrounding notes to create several **motifs**, which are short recognizable musical ideas. Motifs recur, develop and respond to one another over longer musical **phrases**, comparable to sentences in a piece of music.

The melody is not simply a scan through the increasing m/z values. It explores the actual distribution of supported pitches, favors manageable intervals (distances between notes), and occasionally uses less prominent notes to connect stronger ones. Jazz and blues can use a brief chromatic passing note, meaning a note outside the chosen scale that connects two notes within it, only if a corresponding point exists in the spectrum.

### 5. Turning the features of the spectrum into rhythm

Rhythm describes when musical notes occur and how long they last. A **beat** is the regular pulse of the music, and the **tempo**, usually expressed in beats per minute (BPM), indicates how quickly that pulse repeats. A **bar** groups beats together; this application uses four beats per bar.

Peak intensity, the combined intensity of groups assigned to a note, and the separation between modeled ion frequencies influence the length and spacing of notes. Stronger points generally have longer notes, while larger spectral separations can introduce more breathing space. Note timings are arranged on a musical beat grid (a process called quantization) to give the piece an understandable rhythm.

The distribution of spectral intensities, their concentration in particular regions and effective diversity of notes influence the tempo, duration of phrases, pattern of recurring motifs and development of the composition. Piano allows relatively spacious phrasing, while jazz and blues use a triplet based grid and characteristic rhythmic patterns. A triplet divides a beat into three equal parts; **swing** is a rhythmic feel in which paired notes are played with unequal durations.

Native examples are designed to last around two minutes. Peptide compositions are usually shorter, as their theoretical spectra have fewer features to develop into music.

### 6. Harmonizing the melody

A **chord** is a set of notes sounded together. **Harmony** describes how those notes support the melody and how the chords relate to one another. A **chord progression** is the sequence of chords through a piece. The lowest supporting note forms the **bass**, while accompanying notes provide additional texture and musical context.

Instead of applying the same chord progression to every protein, Protein Voices assesses the actual melodic notes and the intensity distribution of the spectrum. For each bar, it considers candidate chords suitable for the scale and style. A mathematical optimization evaluates how well each chord supports the melody, the overall distribution of spectral pitches and the region of the spectrum that inspired the current phrase. It also favors smooth transitions between chords, permits them to sustain across bars, and ends on the tonic (the chord built on the central note).

Piano accompaniment is placed in the spaces between melody notes. The jazz and blues styles have their own characteristic bass rhythms and chord vocabulary. These supporting notes are musically composed, rather than individually assigned to spectral peaks, but are played using the same instrument derived from the spectrum. This is how the scientific data and the musical interpretation complement each other.

### 7. Reproducibility and interpretation

No random sampling is used to generate the score. The same canonical spectrum and musical style produce the same composition. The goal is that differences in spectra are reflected in differences in pitch, timbre, musical motifs, rhythm and harmony.

The approach is not a literal sound recording of a mass spectrometer. No inverse Fourier transform of an experimental transient is performed in this version. The waves shown in the interface are taken from the synthesized audio. The project interprets data artistically; the musical similarities or differences are not validated measures of biological relatedness. Charge state distributions, measurement conditions, noise, spectral processing and the limited number of distinct musical notes may influence what is heard. Different proteins are not guaranteed to have uniquely distinguishable musical identities.

## Sources of the experimental spectra

### Human milk lactoferrin (LF)

The spectrum was acquired by Jing Zhu during her time in Albert Heck's laboratory at Utrecht University. The experimental work used ion exchange chromatography of human milk fractions followed by native MS analysis on a modified Q Exactive Plus Orbitrap with ultra high mass range capabilities. The included spectrum focuses on a region containing lactoferrin proteoforms rather than the entire acquisition range.

- Zhu, J.; Bauzá-Martinez, J.; Gouw, J. W.; Zhao, X.; Heck, A. J. R.; Stahl, B.; Reiding, K. R.; Dingess, K. A. (2025). [The ferroform and glycoform landscape of human milk lactoferrin dissected through hybrid mass spectrometric approaches](https://doi.org/10.3389/fnut.2025.1697081). _Frontiers in Nutrition_, 12, 1697081.
- Original MS data: [MassIVE MSV000097762](https://massive.ucsd.edu/ProteoSAFe/dataset.jsp?accession=MSV000097762).
- Included file: `lactoferrin.csv`, 275 positive spectral points.

### Fetuin

Fetuin is a glycoprotein found in blood. The native MS example was obtained from the `glycoNativeMS` repository developed by researchers in Albert Heck's laboratory at Utrecht University.

- Original spectrum: [Fetuin_nativeMS.txt](https://github.com/Yang0014/glycoNativeMS/blob/master/inst/extdata/Fetuin_nativeMS.txt) in the [glycoNativeMS GitHub repository](https://github.com/Yang0014/glycoNativeMS).
- Repository method reference: Yang, Y.; Liu, F.; Franc, V.; Halim, L. A.; Schellekens, H.; Heck, A. J. R. (2016). [Hybrid mass spectrometry approaches in glycoprotein analysis and their usage in scoring biosimilarity](https://doi.org/10.1038/ncomms13397). _Nature Communications_, 7, 13397.
- Related experimental fetuin study using this repository: Lin, Y. H.; Franc, V.; Heck, A. J. R. (2018). [Similar Albeit Not the Same: In-Depth Analysis of Proteoforms of Human Serum, Bovine Serum, and Recombinant Human Fetuin](https://doi.org/10.1021/acs.jproteome.8b00318). _Journal of Proteome Research_, 17, 2861 to 2869.
- Included file: `fetuin.csv`. The supplied profile (`fetuin(1).csv`) contained 16,750 rows, of which 9,521 had positive intensity. It was reduced to 1,254 positive local intensity maxima before inclusion. The m/z and intensity values of every selected point match the corresponding original data point; no new peaks were generated. This preprocessing was performed outside the application.

### Erythropoietin (EPO): epoetin beta and epoetin zeta

Erythropoietin is a glycoprotein hormone involved in the regulation of red blood cell production. Epoetin beta and zeta are recombinant forms of human erythropoietin with the same protein backbone but potentially different glycosylation profiles. These examples are particularly interesting for comparing how differences in proteoform distributions influence music derived from the spectra.

Both experimental native MS spectra were obtained directly from the Heck Lab `glycoNativeMS` repository:

| Sample       | Original source                                                                                                                   | Original profile rows | Positive profile rows | Retained measured maxima |
| :----------- | :-------------------------------------------------------------------------------------------------------------------------------- | --------------------: | --------------------: | -----------------------: |
| Epoetin beta | [Epoetin Beta native MS.txt](https://github.com/Yang0014/glycoNativeMS/blob/master/inst/extdata/Epoetin%20Beta%20native%20MS.txt) |                20,429 |                12,569 |                    1,422 |
| Epoetin zeta | [Epoetin Zeta native MS.txt](https://github.com/Yang0014/glycoNativeMS/blob/master/inst/extdata/Epoetin%20Zeta%20native%20MS.txt) |                 9,269 |                 5,854 |                      683 |

- Publication: Yang, Y.; Liu, F.; Franc, V.; Halim, L. A.; Schellekens, H.; Heck, A. J. R. (2016). [Hybrid mass spectrometry approaches in glycoprotein analysis and their usage in scoring biosimilarity](https://doi.org/10.1038/ncomms13397). _Nature Communications_, 7, 13397. Figure 6a compares native MS spectra of recombinant EPO products, including epoetin beta and zeta.
- Included files: `epoetin_beta.csv` and `epoetin_zeta.csv`.
- Preprocessing: all positive local maxima were selected from the original profile spectra in ascending m/z order. For a flat maximum, the middle measured point is selected. Each retained row preserves the exact measured m/z and intensity. There was no interpolation, smoothing, deconvolution, intensity threshold or additional removal of weak maxima. Both peak lists fall below 5,000 rows without further filtering. This was performed outside the application. Local maxima can include noise, and the difference in peak counts may also reflect acquisition or processing differences rather than molecular diversity alone.

### GroEL chaperonin

GroEL is a bacterial chaperonin that helps proteins fold. Its assembly of 14 subunits is an example of a much larger protein complex than the glycoproteins above.

- Source: [UniDec example native MS data, GroEL UniDec.txt](https://github.com/michaelmarty/UniDec/blob/master/unidec/bin/Example%20Data/GroEL%20UniDec.txt), from the [UniDec repository](https://github.com/michaelmarty/UniDec) maintained by Michael Marty and colleagues.
- UniDec reference: Marty, M. T.; Baldwin, A. J.; Marklund, E. G.; Hochberg, G. K. A.; Benesch, J. L. P.; Robinson, C. V. (2015). [Bayesian Deconvolution of Mass and Ion Mobility Spectra: From Binary Interactions to Polydisperse Ensembles](https://doi.org/10.1021/acs.analchem.5b00140). _Analytical Chemistry_, 87, 4370 to 4376. This is the software reference, not a claim that the specific example spectrum was published in that article.
- Included file: `groel.csv`, converted to two CSV columns; 4,935 rows, of which 3,435 have positive intensity. The example is attributed to the repository file identified by the project author.

### HTRA1: wild type and R274Q mutant

These two experimental spectra illustrate the potential of sonifying changes in protein oligomerization. The wild type sample is predominantly trimeric (reported mean 75.5% trimer), whereas the R274Q mutant is predominantly monomeric (reported mean 84.0% monomer). Both preparations contain mixed oligomeric species and the mutant differs in sequence by one amino acid; these are not purely isolated oligomers of an identical protein sequence.

- Beaufort, N. et al. (2024). [Rational correction of pathogenic conformational defects in HTRA1](https://doi.org/10.1038/s41467-024-49982-8). _Nature Communications_, 15, 5944.
- [Original Excel source data](https://static-content.springer.com/esm/art%3A10.1038%2Fs41467-024-49982-8/MediaObjects/41467_2024_49982_MOESM18_ESM.xlsx), sheet `Fig. 1`, panel 1e. Columns AN and AO correspond to wild type HTRA1; AP and AQ correspond to R274Q.
- Included files: `HTRA1_wt_trimer-rich.csv` (17,067 rows, 14,764 positive) and `HTRA1_R274Q_monomer-rich.csv` (19,713 rows, 17,126 positive). Both complete experimental arrays were retained without peak picking. One zero intensity m/z entry formatted with a decimal comma and asterisk was converted to a numerical value for CSV compatibility.

## Acknowledgements

Protein Voices was conceived by Julia Bauzá-Martinez. Special thanks to Martin Krzywinski for his help in reframing the original approach to making music with mass spectrometry data, particularly for the idea of using the spectrum as the basis for a musical instrument and distinguishing the instrument's timbre from the composition it plays. If you don't know his work, I highly recommend exploring [his website](https://mk.bcgsc.ca/). He is a true genius at turning data into art. You can also listen to [his own musical interpretation of the lactoferrin spectrum on YouTube](https://www.youtube.com/watch?v=N1iTQaR7GDY).

Thanks also to Jing Zhu and the researchers who generated and publicly shared the experimental native mass spectra and to the UniDec and UniProt teams for their resources.

The original data sources retain their respective attribution and reuse terms. Please cite them when using or redistributing the spectra.
