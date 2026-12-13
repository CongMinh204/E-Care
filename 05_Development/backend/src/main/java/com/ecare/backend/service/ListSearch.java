package com.ecare.backend.service;

import java.text.Normalizer;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/** Search text and paging of list screens that search on the back end. */
public final class ListSearch {

    public static final int DEFAULT_SIZE = 10;
    public static final int MAX_SIZE = 50;

    private ListSearch() {
    }

    /**
     * LIKE pattern for the search box, or null when the box is empty. The text loses its Vietnamese accents
     * (the query compares names accent-insensitively) and LIKE wildcards are escaped with a backslash.
     */
    public static String likePattern(String query) {
        if (query == null || query.isBlank()) {
            return null;
        }
        String plain = Normalizer.normalize(query.trim(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replace('đ', 'd')
                .replace('Đ', 'D')
                .toLowerCase();
        String escaped = plain.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_").replace("[", "\\[");
        return "%" + escaped + "%";
    }

    /** Page number from 0 and page size, kept inside sensible limits. */
    public static Pageable page(Integer page, Integer size, Sort sort) {
        int p = page == null || page < 0 ? 0 : page;
        int s = size == null || size < 1 ? DEFAULT_SIZE : Math.min(size, MAX_SIZE);
        return PageRequest.of(p, s, sort);
    }
}
