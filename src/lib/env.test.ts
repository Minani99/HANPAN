import { describe, expect, it } from 'vitest';
import { parsePublicEnv } from './env';

describe('lib/env', () => {
  it('URL과 anon 키가 모두 있어야 supabase 설정으로 본다', () => {
    expect(parsePublicEnv({}).supabase).toBeNull();
    expect(parsePublicEnv({ VITE_SUPABASE_URL: 'https://abc.supabase.co' }).supabase).toBeNull();
    expect(parsePublicEnv({ VITE_SUPABASE_ANON_KEY: 'key' }).supabase).toBeNull();
    expect(
      parsePublicEnv({ VITE_SUPABASE_URL: ' https://abc.supabase.co/ ', VITE_SUPABASE_ANON_KEY: ' key ' }).supabase,
    ).toEqual({ url: 'https://abc.supabase.co', anonKey: 'key' });
  });

  it('http(s)가 아닌 URL은 무시한다', () => {
    expect(
      parsePublicEnv({ VITE_SUPABASE_URL: 'javascript:alert(1)', VITE_SUPABASE_ANON_KEY: 'key' }).supabase,
    ).toBeNull();
    expect(parsePublicEnv({ VITE_SUPABASE_URL: 'not a url', VITE_SUPABASE_ANON_KEY: 'key' }).supabase).toBeNull();
  });

  it('카카오 로그인은 명시적으로 true일 때만 켠다', () => {
    expect(parsePublicEnv({}).kakaoAuthEnabled).toBe(false);
    expect(parsePublicEnv({ VITE_AUTH_KAKAO_ENABLED: 'TRUE' }).kakaoAuthEnabled).toBe(true);
    expect(parsePublicEnv({ VITE_AUTH_KAKAO_ENABLED: '1' }).kakaoAuthEnabled).toBe(false);
  });

  it('카카오맵 JavaScript 키: 앞뒤 공백 제거, 영문·숫자·_·-만(128자 이하), 아니면 null', () => {
    expect(parsePublicEnv({}).kakaoMapJsKey).toBeNull();
    expect(parsePublicEnv({ VITE_KAKAO_MAP_JS_KEY: '' }).kakaoMapJsKey).toBeNull();
    expect(parsePublicEnv({ VITE_KAKAO_MAP_JS_KEY: ' kakao-js-key-dummy ' }).kakaoMapJsKey).toBe('kakao-js-key-dummy');
    expect(parsePublicEnv({ VITE_KAKAO_MAP_JS_KEY: '0123456789abcdef0123456789abcdef' }).kakaoMapJsKey).toBe(
      '0123456789abcdef0123456789abcdef',
    );
    for (const bad of ['a b', 'key&autoload=true', 'key"', 'a'.repeat(129), '키']) {
      expect(parsePublicEnv({ VITE_KAKAO_MAP_JS_KEY: bad }).kakaoMapJsKey, bad).toBeNull();
    }
  });

  it('의견 보내기 주소: https만(앞뒤 공백 제거), 없거나 형식이 틀리면 null', () => {
    expect(parsePublicEnv({}).feedbackUrl).toBeNull();
    expect(parsePublicEnv({ VITE_FEEDBACK_URL: '' }).feedbackUrl).toBeNull();
    expect(parsePublicEnv({ VITE_FEEDBACK_URL: ' https://forms.example/hanpan-beta ' }).feedbackUrl).toBe(
      'https://forms.example/hanpan-beta',
    );
    for (const bad of ['javascript:alert(1)', 'http://forms.example/a', 'data:text/html,x', 'https://forms.example/a b']) {
      expect(parsePublicEnv({ VITE_FEEDBACK_URL: bad }).feedbackUrl, bad).toBeNull();
    }
  });

  it('사이트 URL', () => {
    expect(parsePublicEnv({ VITE_SITE_URL: 'http://localhost:5173' }).siteUrl).toBe('http://localhost:5173');
    expect(parsePublicEnv({ VITE_SITE_URL: '' }).siteUrl).toBeNull();
  });
});
