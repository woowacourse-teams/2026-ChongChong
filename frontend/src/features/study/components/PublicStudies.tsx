import { Suspense } from 'react';
import { useSubmitSearch } from '../hooks/useSubmitSearch';
import { ErrorBoundary, getErrorMessage } from 'react-error-boundary';
import Spinner from '../../../shared/ui/Spinner';
import ErrorContent from '../../../shared/ui/ErrorContent';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import studyQueries from '../queries';
import EmptyContent from '../../../shared/ui/EmptyContent';
import List from '../../../shared/ui/List';
import Badge from '../../../shared/ui/Badge';
import { Search, SearchEmptyContent } from './Search';
import { URL_POLICY } from '../../../shared/policy/urlPolicy';
import { typography } from '../../../styles/global';
import { HorizontalStudyCard } from './StudyContentCard';
import { SEARCH_QUERY_KEY } from '../hooks/useSubmitSearch';
import InfiniteScrollArea from '../../../shared/widgets/InfiniteScrollArea';
import useInfiniteScroll from '../../../shared/hooks/useInfiniteScroll';

export default function PublicStudies() {
  const [searchParams] = useSearchParams();
  const keyword = searchParams.get(SEARCH_QUERY_KEY) ?? '';

  return <PublicStudiesContent key={keyword} />;
}

function PublicStudiesContent() {
  const { searchQuery, searchValue, handleSearchValue, handleSubmit } = useSubmitSearch();

  return (
    <section aria-label="스터디 둘러보기">
      <Search
        onSubmit={handleSubmit}
        searchValue={searchValue}
        changeSearchValue={handleSearchValue}
      />
      <ErrorBoundary
        fallbackRender={({ error }) => <ErrorContent message={getErrorMessage(error)} />}
      >
        <Suspense fallback={<Spinner />}>
          <StudySearchResults keyword={searchQuery} />
        </Suspense>
      </ErrorBoundary>
    </section>
  );
}

function StudySearchResults({ keyword }: { keyword: string | undefined }) {
  const {
    data: studies,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useSuspenseInfiniteQuery({
    ...studyQueries.publicList(keyword),
    select: (data) => data.pages.flatMap((page) => page.studies),
  });

  const loadMoreRef = useInfiniteScroll({
    hasNextPage: hasNextPage && !isFetchNextPageError,
    isFetchingNextPage,
    fetchNextPage,
  });

  function renderEmptyContent(keyword: string | undefined) {
    if (keyword) return <SearchEmptyContent />;
    else return <EmptyContent message="아직 공개된 스터디가 없어요" />;
  }

  return (
    <>
      {studies.length === 0 ? (
        renderEmptyContent(keyword)
      ) : (
        <InfiniteScrollArea callbackRef={loadMoreRef} isFetchingNextPage={isFetchingNextPage}>
          <List>
            {studies.map((study) => (
              <List.Item key={study.id}>
                <Link {...URL_POLICY.toPublicStudyJoinInfo(study.id)}>
                  <HorizontalStudyCard
                    study={{
                      name: study.name,
                      imageUrl: study.imageUrl,
                      description: study.description,
                      memberCount: study.memberCount,
                    }}
                    badges={
                      <Badge
                        variant="brandSolid"
                        size="small"
                        css={{ ...typography.label, padding: '5px 10px' }}
                      >
                        모집 중
                      </Badge>
                    }
                  />
                </Link>
              </List.Item>
            ))}
          </List>
        </InfiniteScrollArea>
      )}
    </>
  );
}
