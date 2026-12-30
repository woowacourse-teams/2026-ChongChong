import userEvent from '@testing-library/user-event';
import { Routes } from 'react-router';
import { render, type RenderOptions } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { BrowserRouter, MemoryRouter } from 'react-router';
import { http, HttpResponse } from 'msw';
import { ToastProvider } from '../shared/providers/ToastProvider';
import { FunnelNavigationProvider } from '../shared/providers/FunnelNavigationProvider';
import { server } from '../mocks/msw-node';
import { clearAccessToken, setAccessToken } from '../features/login/accessToken';
import { userTable } from '../features/user/mocks/db';

interface WrapperParams {
  browserHistory?: boolean;
  initialEntries?: string[];
  routes?: (element: React.ReactNode) => React.ReactNode;
  queryClient?: QueryClient;
}

export function mockResponse<T>(url: string, studies: T[]) {
  server.use(http.get(url, () => HttpResponse.json({ studies })));
}

export function createWrapper({
  browserHistory = false,
  initialEntries,
  routes,
  queryClient: providedQueryClient,
}: WrapperParams = {}) {
  const queryClient =
    providedQueryClient ??
    new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });

  return function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          {browserHistory ? (
            <BrowserRouter>
              <FunnelNavigationProvider>
                {routes ? <Routes>{routes(children)}</Routes> : children}
              </FunnelNavigationProvider>
            </BrowserRouter>
          ) : (
            <MemoryRouter initialEntries={initialEntries}>
              <FunnelNavigationProvider>
                {routes ? <Routes>{routes(children)}</Routes> : children}
              </FunnelNavigationProvider>
            </MemoryRouter>
          )}
        </ToastProvider>
      </QueryClientProvider>
    );
  };
}

export function setup(jsx: React.ReactNode, renderOptions?: RenderOptions) {
  return {
    user: userEvent.setup(),
    ...render(jsx, renderOptions),
  };
}

export function login(userName: string) {
  const user = userTable.findFirst((q) => q.where({ name: userName }));
  if (!user) {
    throw new Error('존재하는 테스트 환경 유저입니다');
  }
  setAccessToken(String(user.id));
}

export function logout() {
  clearAccessToken();
}
