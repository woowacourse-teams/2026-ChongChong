import type { CSSProperties } from 'react';
import EmptyContent from '../../../shared/ui/EmptyContent';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import Badge from '../../../shared/ui/Badge';
import useInfiniteScroll from '../../../shared/hooks/useInfiniteScroll';
import InfiniteScrollArea from '../../../shared/widgets/InfiniteScrollArea';
import noticeQueries from '../queries';
import NoticeList from './NoticeList';
import type { MemberNoticeSummary, Notice } from '../types';
import { readStatusBadge } from '../constants';

interface Props {
  studyId: number;
}

const sectionStyle = {
  display: 'flex',
  flex: 1,
  flexDirection: 'column',
} satisfies CSSProperties;

function isMemberNoticeSummary(notice: Notice): notice is MemberNoticeSummary {
  return 'readStatus' in notice;
}

export default function MemberNoticeListContent({ studyId }: Props) {
  const {
    data: notices,
    fetchNextPage,
    hasNextPage,
    isFetching,
  } = useSuspenseInfiniteQuery({
    ...noticeQueries.list(studyId),
    select: (data) => data.pages.flatMap((page) => page.notices).filter(isMemberNoticeSummary),
  });

  const loadMoreRef = useInfiniteScroll({
    hasNextPage,
    isFetching,
    fetchNextPage,
  });

  return (
    <section css={sectionStyle}>
      {notices.length === 0 ? (
        <EmptyContent message="아직 공지가 없어요" />
      ) : (
        <InfiniteScrollArea callbackRef={loadMoreRef} isFetching={isFetching}>
          <NoticeList notices={notices} studyId={studyId}>
            {(notice) => {
              const badge = readStatusBadge[notice.readStatus];

              return (
                <Badge variant={badge.variant} size="small">
                  {badge.label}
                </Badge>
              );
            }}
          </NoticeList>
        </InfiniteScrollArea>
      )}
    </section>
  );
}
