package tn.esprit.rescueops.training.dto;

import java.util.List;

public record SimulationPageResponse<T>(List<T> content, int page, int size,
                                       long totalElements, int totalPages,
                                       boolean first, boolean last) {
}
