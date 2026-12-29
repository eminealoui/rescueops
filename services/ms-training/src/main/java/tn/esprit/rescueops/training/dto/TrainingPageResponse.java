package tn.esprit.rescueops.training.dto;

import org.springframework.data.domain.Page;

import java.util.List;
import java.util.function.Function;

/** Enveloppe paginée stable des historiques du module ms-training. */
public record TrainingPageResponse<T>(List<T> content, int page, int size, long totalElements,
                                      int totalPages, boolean first, boolean last) {

    public static <S, T> TrainingPageResponse<T> from(Page<S> source, Function<S, T> mapper) {
        return new TrainingPageResponse<>(source.getContent().stream().map(mapper).toList(),
                source.getNumber(), source.getSize(), source.getTotalElements(), source.getTotalPages(),
                source.isFirst(), source.isLast());
    }
}
