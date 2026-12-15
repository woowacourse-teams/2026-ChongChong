import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { merge } from 'webpack-merge';
import { createCommonConfig } from './webpack.common.js';

const dirname = path.dirname(fileURLToPath(import.meta.url));

// 일반 개발 환경의 mock/API/분석 설정이 E2E에 섞이지 않게 한다.
process.env.USE_MSW = 'false';
process.env.SENTRY_DSN = '';
process.env.POSTHOG_PROJECT_TOKEN = '';
process.env.POSTHOG_HOST = '';
process.env.KAKAO_REST_API_KEY = '';

export default merge(
  createCommonConfig({ envFile: null, environment: 'local', assetFilename: 'assets/[name][ext]' }),
  {
    mode: 'development',
    devtool: 'cheap-module-source-map',
    output: { filename: 'bundle.js', chunkFilename: '[name].js' },
    devServer: {
      host: 'localhost',
      port: 3105,
      open: false,
      hot: false,
      historyApiFallback: true,
      static: [{ directory: path.join(dirname, 'src/pwa'), publicPath: '/pwa' }],
      proxy: [{ context: ['/api'], target: process.env.E2E_API_URL, changeOrigin: true }],
    },
  },
);
