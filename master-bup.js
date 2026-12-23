"use strict";

// Original residue masses, with illustrative length-based weights.
// This is an intentionally simplified theoretical peptide MS/MS simulator.
const aminoAcidMasses=Object.freeze({
    A:71.03711,R:156.10111,N:114.04293,D:115.02694,
    C:103.00919,E:129.04259,Q:128.05858,G:57.02146,
    H:137.05891,I:113.08406,L:113.08406,K:128.09496,
    M:131.04049,F:147.06841,P:97.05276,S:87.03203,
    T:101.04768,W:186.07931,Y:163.06333,V:99.06841
});
const PROTON_MASS=1.00728,H2O_MASS=18.01056;

function normalizePeptide(raw) {
    const sequence=String(raw).toUpperCase().replace(/\s+/g,"");
    if(sequence.length<2||sequence.length>100)
        throw new Error("Enter a peptide of 2 to 100 amino acids.");
    const invalid=[...new Set([...sequence].filter(aa=>!Object.prototype.hasOwnProperty.call(aminoAcidMasses,aa)))];
    if(invalid.length)throw new Error("Invalid amino acid code: "+invalid.join(", ")+". Use the 20 standard one letter codes.");
    return sequence;
}
function computeFragments(raw, assignIntensity=true) {
    const sequence=normalizePeptide(raw);
    const fragments=[];
    const toyIntensity=(length,series)=>assignIntensity?(0.35+0.65*Math.sin(Math.PI*length/sequence.length))*(series==="b"?.82:1):1;
    let mass=PROTON_MASS;
    // A peptide with n residues has n-1 peptide-bond cleavage sites.
    // The full-length precursor is not a b_n/y_n fragment.
    for(let i=0;i<sequence.length-1;i++){
        mass+=aminoAcidMasses[sequence[i]];
        fragments.push({ion:"b"+(i+1),series:"b",fragment:sequence.slice(0,i+1),mz:mass,intensity:toyIntensity(i+1,"b")});
    }
    mass=PROTON_MASS+H2O_MASS;
    for(let i=sequence.length-1;i>=1;i--){
        mass+=aminoAcidMasses[sequence[i]];
        fragments.push({ion:"y"+(sequence.length-i),series:"y",fragment:sequence.slice(i),mz:mass,intensity:toyIntensity(sequence.length-i,"y")});
    }
    return {sequence,fragments};
}
