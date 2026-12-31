# KaTeX 0.16.9

[공식 npm 배포본](https://www.npmjs.com/package/katex/v/0.16.9)의 압축 JS, CSS, WOFF2 글꼴 20개와 [MIT 라이선스](LICENSE)를 포함합니다. 수식 미리보기와 PNG 저장이 오프라인에서도 작동하도록 `bundle-css.js`가 CSS에 WOFF2 글꼴을 넣고 `katex-style.js`로 묶습니다. 브라우저에서 파일을 직접 열 때 차단되는 `fetch()` 요청이 필요하지 않습니다.

저장소 루트에서 다음 명령으로 npm 배포본의 SHA-512를 확인한 뒤 같은 파일을 만들 수 있습니다.

```sh
(
  set -e
  dest="$PWD/vendor/katex"
  cd "$(mktemp -d)"
  npm pack katex@0.16.9 --registry=https://registry.npmjs.org --ignore-scripts
  expected='fsSYjWS0EEOwvy81j3vRA8TEAhQhKiqO+FQaKWp0m39qwOzHVBgAUBIXWj1pB+O2W3fIpNa6Y9KSKCVbfPhyAQ=='
  test "$(openssl dgst -sha512 -binary katex-0.16.9.tgz | openssl base64 -A)" = "$expected"
  tar xzf katex-0.16.9.tgz
  cp package/LICENSE package/dist/katex.min.js "$dest/"
  node "$dest/bundle-css.js" package/dist
)
```
