// 이 서비스의 공개 주소. 기본 언어가 아니면 ?lang= 을 붙인다(slug가 언어별 색인마다 달라서).
import { defaultLanguage } from './genrank.mjs';

const q = (language) => (language && language !== defaultLanguage() ? `?lang=${language}` : '');

export const brandPath = (slug, language) => `/brand/${encodeURIComponent(slug)}${q(language)}`;
export const tabPath = (slug, category, language) => `/brand/${encodeURIComponent(slug)}/${encodeURIComponent(category)}${q(language)}`;
export const categoryPath = (category, language) => `/category/${encodeURIComponent(category)}${q(language)}`;
export const tabJsonPath = (slug, category, language) => `/tab/${encodeURIComponent(slug)}/${encodeURIComponent(category)}.json${q(language)}`;
export const ogPath = (pagePath) => `/og${pagePath.replace(/(\?|$)/, '.png$1')}`;
