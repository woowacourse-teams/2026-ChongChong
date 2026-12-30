import { Link } from 'react-router';
import { URL_POLICY } from '../../../shared/policy/urlPolicy';
import { Paragraph, Text } from '../../../shared/ui/Typography';
import type { CSSProperties, ReactNode } from 'react';
import type { CSSObject } from '@emotion/react';
import { tokens, typography } from '../../../styles/global';
import LaptopLogo from '../../../shared/assets/icons/laptop-icon.svg?width=360&as=webp';
import CheckLogo from '../../../shared/assets/icons/check-icon.svg?width=360&as=webp';
import InviteLogo from '../../../shared/assets/icons/invite-icon.svg';
import { usePostHog } from '@posthog/react';

const BANNER_THEMES = {
  brand: {
    background: tokens.bg.brand,
    text: tokens.text.onBrand,
  },
  mint: {
    background: '#EEFAF5',
    text: tokens.text.primary,
  },
};

type BannerTheme = keyof typeof BANNER_THEMES;

const BannerStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: tokens.spacing[3],
  padding: tokens.spacing[5],
  borderRadius: tokens.radius.lg,
  marginBottom: tokens.spacing[8],
} satisfies CSSProperties;

const BannerTextStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: tokens.spacing[2],
  minWidth: 0,
} satisfies CSSProperties;

const BannerTitleStyle = {
  margin: 0,
  color: 'inherit',
  fontWeight: tokens.fontWeight.semibold,
} satisfies CSSProperties;

const BannerSubTextStyle = {
  margin: 0,
  color: 'inherit',
} satisfies CSSProperties;

const InviteLinkStyle = {
  ...typography.bodyStrong,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  alignSelf: 'flex-start',
  gap: tokens.spacing[2],
  marginTop: tokens.spacing[3],
  color: tokens.text.brand,
} satisfies CSSObject;

interface BannerProps {
  title: string;
  content: ReactNode;
  image: string;
  theme?: BannerTheme;
}

function SubText({ text }: { text: string }) {
  return (
    <Paragraph variant="body" css={BannerSubTextStyle}>
      {text}
    </Paragraph>
  );
}

export function Banner({ title, content, image, theme = 'brand' }: BannerProps) {
  const colors = BANNER_THEMES[theme];

  return (
    <div
      css={[
        BannerStyle,
        {
          background: colors.background,
          color: colors.text,
        },
      ]}
    >
      <div css={BannerTextStyle}>
        <Paragraph variant="title" css={BannerTitleStyle}>
          {title}
        </Paragraph>
        {content}
      </div>
      <img src={image} alt="" css={{ width: '120px', height: '120px' }} />
    </div>
  );
}

export function CheeringBanner({ username }: { username: string }) {
  return (
    <Banner
      title={`${username}님, 오늘도 화이팅!`}
      content={<SubText text="리마인드는 총총이 대신 보낼게요" />}
      image={LaptopLogo}
    />
  );
}

export function TodoBanner({ username, todoCount }: { username: string; todoCount: number }) {
  return (
    <Banner
      title={`${username}님, 할 일이 ${todoCount}건 있어요`}
      content={<SubText text="리마인드는 총총이 대신 보낼게요" />}
      image={CheckLogo}
    />
  );
}

export function InviteMemberBanner({
  studyId,
  invitePageLink,
}: {
  studyId: number;
  invitePageLink: string;
}) {
  const posthog = usePostHog();

  const handleInviteClick = () => {
    posthog?.capture('invite_banner_clicked', {
      study_id: studyId,
      location: 'study_detail_page',
    });
  };

  return (
    <Banner
      title={'함께할 스터디원을 초대해 보세요'}
      content={
        <Link
          {...URL_POLICY.toInvitePage(invitePageLink)}
          css={InviteLinkStyle}
          onClick={handleInviteClick}
        >
          <Text variant="inherited">초대하러 가기</Text>
          <Text variant="inherited" aria-hidden="true">
            →
          </Text>
        </Link>
      }
      image={InviteLogo}
      theme="mint"
    />
  );
}
