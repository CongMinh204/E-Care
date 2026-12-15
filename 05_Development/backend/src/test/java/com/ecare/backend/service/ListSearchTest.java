package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

class ListSearchTest {

    @Test
    void emptySearchMeansNoFilter() {
        assertThat(ListSearch.likePattern(null)).isNull();
        assertThat(ListSearch.likePattern("   ")).isNull();
    }

    @Test
    void patternDropsAccentsAndCase() {
        assertThat(ListSearch.likePattern(" Trần Quân ")).isEqualTo("%tran quan%");
        assertThat(ListSearch.likePattern("Đức")).isEqualTo("%duc%");
    }

    @Test
    void likeWildcardsAreEscaped() {
        assertThat(ListSearch.likePattern("50%_[a")).isEqualTo("%50\\%\\_\\[a%");
    }

    @Test
    void pageAndSizeStayInsideLimits() {
        Pageable p = ListSearch.page(-3, 500, Sort.unsorted());
        assertThat(p.getPageNumber()).isZero();
        assertThat(p.getPageSize()).isEqualTo(ListSearch.MAX_SIZE);
        assertThat(ListSearch.page(null, null, Sort.unsorted()).getPageSize()).isEqualTo(ListSearch.DEFAULT_SIZE);
    }
}
