import { Paragraph } from './Typography';
import emptyIcon from '../assets/icons/error-icon.svg';
import type { CSSProperties } from 'react';
import { tokens } from '../../styles/global';

interface ErrorContentProps {
  message: string | undefined;
}

const divStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: tokens.spacing[1],
  justifyContent: 'center',
  alignItems: 'center',
  margin: 'auto 0',
} satisfies CSSProperties;

const messageStyle = {
  color: tokens.text.muted,
} satisfies CSSProperties;

export default function ErrorContent({ message = '요청이 실패했습니다.' }: ErrorContentProps) {
  return (
    <div css={divStyle}>
      <img src={emptyIcon} width={150} height={150} alt="오류" />
      <Paragraph variant="sectionLabel" css={messageStyle}>
        {message}
      </Paragraph>
    </div>
  );
}
