import AssignmentList from './AssignmentList';
import { CSSProperties } from 'react';
import EmptyContent from '../../../shared/ui/EmptyContent';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import assignmentQueries from '../queries';
import Badge from '../../../shared/ui/Badge';
import useInfiniteScroll from '../../../shared/hooks/useInfiniteScroll';
import InfiniteScrollArea from '../../../shared/widgets/InfiniteScrollArea';
import type { Assignment, MemberAssignmentSummary } from '../types';
import { submissionStatusBadge } from '../constants';

interface Props {
  studyId: number;
}

const sectionStyle = {
  display: 'flex',
  flex: 1,
  flexDirection: 'column',
} satisfies CSSProperties;

function isMemberAssignmentSummary(assignment: Assignment): assignment is MemberAssignmentSummary {
  return !('isComplete' in assignment);
}

export default function MemberAssignmentListContent({ studyId }: Props) {
  const {
    data: assignments,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useSuspenseInfiniteQuery({
    ...assignmentQueries.list(studyId),
    select: (data) =>
      data.pages.flatMap((page) => page.assignments).filter(isMemberAssignmentSummary),
  });

  const loadMoreRef = useInfiniteScroll({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  return (
    <section css={sectionStyle}>
      {assignments.length === 0 ? (
        <EmptyContent message="아직 과제가 없어요" />
      ) : (
        <InfiniteScrollArea callbackRef={loadMoreRef} isFetchingNextPage={isFetchingNextPage}>
          <AssignmentList assignments={assignments} studyId={studyId}>
            {(assignment) => {
              const badge = submissionStatusBadge[assignment.submissionStatus];

              return (
                <Badge variant={badge.variant} size="small">
                  {badge.label}
                </Badge>
              );
            }}
          </AssignmentList>
        </InfiniteScrollArea>
      )}
    </section>
  );
}
