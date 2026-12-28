package tn.esprit.rescueops.training.domain;

/** Destination selected by a learner's action in a published scenario revision. */
public enum TypeTransitionSimulation {
    /** Continue to the situation immediately following the current one; the final situation ends the run. */
    SUIVANTE,
    /** Continue to the explicitly configured situation in the same revision. */
    SITUATION,
    /** Finish the run after recording this answer. */
    FIN
}
