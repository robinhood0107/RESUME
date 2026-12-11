import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const studies = JSON.parse(readFileSync(new URL("../src/data/case-studies.json", import.meta.url)));
const resume = JSON.parse(readFileSync(new URL("../src/data/resume.json", import.meta.url)));
const learning = JSON.parse(readFileSync(new URL("../src/data/learning.json", import.meta.url)));
const explanations = JSON.parse(readFileSync(new URL("../src/data/project-explanations.json", import.meta.url)));
const datePattern = /\b20\d{2}-\d{2}-\d{2}\b|20\d{2}년\s*\d{1,2}월\s*\d{1,2}일/;
const captionText = data => JSON.stringify(data.flatMap(study => study.sections.flatMap(section => section.blocks).flatMap(block => block.kind === "screens" ? block.items.map(item => item.caption) : block.kind === "video" ? [block.description] : [])));

test("각 프로젝트의 상세 경로와 공개 링크가 고유하고 유효하다", () => {
  assert.equal(studies.length, 9);
  assert.equal(new Set(studies.map(s => s.slug)).size, studies.length);
  for (const study of studies) {
    assert.match(study.slug, /^[a-z0-9-]+$/);
    assert.equal(study.links.caseStudy, `/portfolio/${study.slug}/`);
    const external = Object.entries(study.links).filter(([key]) => !["caseStudy", "demo"].includes(key));
    assert.ok(external.length > 0, study.slug);
    for (const [key, value] of external) {
      const url = new URL(value);
      assert.equal(url.protocol, "https:", study.slug);
      if (key === "github") assert.equal(url.hostname, "github.com", study.slug);
    }
    if (study.links.live) assert.notEqual(study.links.live, study.links.presentation, study.slug);
    assert.deepEqual(study.sections.slice(0, 7).map(section => section.heading), [
      "Overview", "Problem", "Product", "System Architecture", "Design Decisions", "Development", "Results",
    ]);
    assert.ok(study.sections.find(section => section.heading === "Product").blocks[0].items.length >= 3);
    assert.ok(study.sections.find(section => section.heading === "Development").blocks[0].text);
    assert.ok(study.sections.find(section => section.heading === "Results").blocks[0].text);
    assert.ok(study.sections.find(section => section.heading === "Design Decisions").blocks[0].items.every(item => item.title && item.text));
    const hasVideo = study.sections.some(section => section.blocks.some(block => block.kind === "video"));
    assert.equal(study.links.demo, hasVideo ? `/portfolio/${study.slug}/#demo` : undefined);
    assert.equal(new Set(study.sections.map(s => s.heading)).size, study.sections.length);
  }
});

test("각 포트폴리오 카드에 상세 경로와 대표 이미지가 있다", () => {
  for (const study of studies) {
    assert.ok(study.links.caseStudy, study.slug);
    assert.ok(study.cover?.src && study.cover.alt && study.cover.width && study.cover.height, study.slug);
    assert.ok(existsSync(resolve("public", study.cover.src.slice(1))), study.slug);
  }
});

test("웹 이력서는 프로젝트를 마지막에 표시하고 데모와 발표 자료를 따로 연결한다", () => {
  const resumePage = readFileSync(new URL("../src/app/resume/page.tsx", import.meta.url), "utf8");
  const headings = [...resumePage.matchAll(/<SectionHeading index="\d+">([^<]+)<\/SectionHeading>/g)].map(match => match[1]);
  assert.deepEqual(headings, ["Profile", "Skills", "Experience", "Activities", "Projects"]);
  const airlock = studies.find(study => study.slug === "prompt-airlock");
  assert.ok(airlock.links.presentation);
  assert.equal(airlock.links.live, "https://prompt-airlock.royaljellynas.org/");
  for (const language of ["ko", "en"]) {
    const projects = resume[language].sections.find(section => section.id === "projects");
    const entry = projects.entries.find(project => project.link === airlock.links.github);
    assert.equal(entry.additional_links.filter(link => link.url === airlock.links.live).length, 1);
  }
  assert.equal(studies.some(study => study.slug === "prompt-airlock-webslide"), false);
  assert.equal(airlock.links.presentation, "https://robinhood0107.github.io/prompt-airlock-webslide/");
  assert.equal(studies.filter(study => study.slug === "prompt-airlock").length, 1);
  assert.equal(Object.values(airlock.links).filter(link => link === airlock.links.presentation).length, 1);
  assert.equal(airlock.sections.some(section => section.heading === "진행보고와 발표 자료"), false);
  assert.equal(JSON.stringify(airlock.sections).includes(airlock.links.presentation), false);
  const component = readFileSync(new URL("../src/components/CaseStudy.tsx", import.meta.url), "utf8");
  assert.match(component, /id=\{study.slug === "prompt-airlock" \? "presentation-materials" : undefined\}/);
  const route = readFileSync(new URL("../src/app/portfolio/[slug]/page.tsx", import.meta.url), "utf8");
  const lookup = readFileSync(new URL("../src/data/caseStudies.ts", import.meta.url), "utf8");
  assert.match(route, /slug: "prompt-airlock-webslide"/);
  assert.match(route, /prompt-airlock\/#presentation-materials/);
  assert.match(route, /if \(slug === "prompt-airlock-webslide"\) \{\s*return <p/);
  assert.match(lookup, /slug === "prompt-airlock-webslide" \? "prompt-airlock"/);
  const irya = studies.find(study => study.slug === "irya");
  assert.equal(irya.links.live, undefined);
  assert.equal(irya.links.presentation, undefined);
  assert.equal(irya.links.introduction, undefined);
  assert.equal(irya.links.github, "https://github.com/kakaotechcampus-4/ktc4-pusan-1");
});

test("학습 기록은 공개 출처 또는 존재하는 내부 사례로 연결된다", () => {
  assert.equal(new Set(learning.map(group => group.title)).size, learning.length);
  const internal = new Set(["/resume/#experience", "/portfolio/prompt-airlock/#presentation-materials", ...studies.map(s => s.links.caseStudy)]);
  for (const group of learning) {
    assert.ok(group.title && group.summary && group.items.length);
    for (const item of group.items) {
      assert.ok(item.title && item.description);
      for (const link of item.links) {
        if (link.href.startsWith("/")) assert.ok(internal.has(link.href), link.href);
        else {
          assert.equal(new URL(link.href).protocol, "https:");
          assert.equal(new URL(link.href).hostname, "github.com");
        }
      }
    }
  }
});

test("개선 수치는 같은 입력과 재현 범위를 함께 설명한다", () => {
  const result = slug => studies.find(study => study.slug === slug).sections.find(section => section.heading === "Results").blocks[0].text;
  assert.match(result("prompt-airlock"), /합성 정상 문서 2,000개/);
  assert.match(result("prompt-airlock"), /64\.4%에서 3\.8%/);
  assert.match(result("irya"), /저장 계층.*사후 재현/);
  assert.match(result("irya"), /360건 중 300건에서 0건/);
  assert.match(result("document-translate"), /일본어 6페이지/);
  assert.match(result("document-translate"), /2회 실행의 중앙값/);
  assert.match(result("document-translate"), /OCR 실행 구간/);
});

test("구조도와 근거 링크가 실제 공개 자산과 HTTPS 출처를 가리킨다", () => {
  for (const study of studies) {
    const architecture = study.sections.find(s => s.heading === "System Architecture");
    const images = architecture.blocks.filter(b => b.kind === "screens").flatMap(b => b.items);
    assert.ok(images.some(image => image.src === `/images/${study.slug}/architecture.svg`), study.slug);
    for (const block of study.sections.flatMap(s => s.blocks).filter(b => b.kind === "references")) {
      for (const item of block.items) {
        assert.equal(new URL(item.href).protocol, "https:");
        assert.ok(item.label);
      }
    }
  }
});

test("OCR 사례는 편집 화면과 번역 처리 상태 사진만 사용한다", () => {
  const study = studies.find(item => item.slug === "document-translate");
  const blocks = study.sections.flatMap(section => section.blocks);
  const images = blocks.filter(block => block.kind === "screens")
    .flatMap(block => block.items)
    .filter(item => item.src !== "/images/document-translate/architecture.svg");
  assert.deepEqual(images.map(item => item.src), [
    "/images/document-translate/editor-screen.png",
    "/images/document-translate/translation-processing.png",
  ]);
  assert.deepEqual(images.map(item => item.title), ["편집 화면", "번역 처리 상태"]);
  assert.ok(images.every(item => item.caption === item.title));
  assert.equal(study.cover.src, images[0].src);
  const gallery = images.filter(item => item.src !== study.cover.src);
  assert.deepEqual([study.cover.src, ...gallery.map(item => item.src)], images.map(item => item.src));
  assert.equal(blocks.filter(block => block.kind === "video").length, 0);
  const component = readFileSync(new URL("../src/components/CaseStudy.tsx", import.meta.url), "utf8");
  assert.match(component, /shot.caption && shot.caption !== shot.title/);
  assert.match(component, /item.src !== cover\?\.src/);
});

test("모든 화면 자산이 실제 파일에 연결된다", () => {
  for (const study of studies) {
    assert.ok(study.sections.some(s => s.blocks.some(b => b.kind === "screens" && b.items.length > 0)), study.slug);
    const images = [study.cover, ...study.sections.flatMap(s => s.blocks).filter(b => b.kind === "screens").flatMap(b => b.items)].filter(Boolean);
    for (const image of images) {
      assert.match(image.src, /^\/(?:images|portfolio-media)\/[a-zA-Z0-9_/-]+\.(?:png|jpe?g|webp|svg)$/);
      assert.ok(existsSync(resolve("public", image.src.slice(1))), image.src);
      assert.ok(image.width > 0 && image.height > 0);
      assert.ok(image.caption, "기존 캡처의 출처 설명이 필요합니다");
    }
  }
});

test("이력서의 모든 프로젝트가 상세 페이지로 연결된다", () => {
  for (const entry of resume.ko.sections.find(s => s.id === "projects").entries) {
    assert.ok(studies.find(s => s.links.github === entry.link || `https://robinhood0107.github.io/RESUME${s.links.caseStudy}` === entry.link), entry.title);
  }
});

test("공개 데이터에 비공개 경로가 남지 않는다", () => {
  const profile = readFileSync(new URL("../src/data/profile.ts", import.meta.url), "utf8");
  const content = JSON.stringify({ studies, resume, profile, learning, explanations });
  assert.doesNotMatch(content, /private-reference|sources_private|[A-Z]:\\|\/mnt\/c\/|\/home\//i);
  const publicCases = JSON.stringify({ studies, learning, explanations });
  assert.ok(!/(?:생년월일|주민등록번호|birth\s*date)\s*[:：]?\s*\d|(?:\+82[- .]?)?0?1[016789][- .]\d{3,4}[- .]\d{4}\b|\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|(?:api[_-]?key|secret[_-]?key|access[_-]?token)\s*[:=]\s*[A-Za-z0-9_-]{16,}/i.test(publicCases), "사례 또는 학습 자료의 개인정보나 키 패턴 확인 필요");
  assert.doesNotMatch(captionText(studies), datePattern);
});

test("날짜 예외와 미디어 경로 제한을 구분한다", () => {
  const sample = [{ sections: [{ blocks: [{ kind: "text", text: "2026-10-23" }, { kind: "screens", items: [{ caption: "화면" }] }] }] }];
  assert.doesNotMatch(captionText(sample), datePattern);
  sample[0].sections[0].blocks[1].items[0].caption = "2026-10-23";
  assert.match(captionText(sample), datePattern);
  const imagePath = /^\/(?:images|portfolio-media)\/[a-zA-Z0-9_/-]+\.(?:png|jpe?g|webp|svg)$/;

  assert.match("/portfolio-media/project/asset.png", imagePath);
  assert.doesNotMatch("/portfolio-media/../../private.png", imagePath);
});
test("목록은 소개와 수치, 대표 이미지와 단일 상세 링크를 표시하고 상세는 모든 설명과 미디어를 보존한다", async () => {
  const { default: ts } = await import("typescript");
  const { createRequire } = await import("node:module");
  const { runInNewContext } = await import("node:vm");
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const require = createRequire(import.meta.url);
  const source = readFileSync(new URL("../src/components/CaseStudy.tsx", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const compiledModule = { exports: {} };
  const imports = {
    "@/data/profile": { assetPath: path => `/RESUME${path}`, ogBase: {}, SITE_URL: "https://example.com/RESUME" },
    "@/components/ProjectLinks": { __esModule: true, default: () => null },
    "@/components/PrintButton": { __esModule: true, default: () => null },
    "@/data/caseStudies": { caseStudies: studies },
    "@/data/project-explanations.json": { __esModule: true, default: explanations },
    "next/image": { __esModule: true, default: props => createElement("img", props) },
    "next/link": { __esModule: true, default: props => createElement("a", props) },
  };
  runInNewContext(compiled, { module: compiledModule, exports: compiledModule.exports, require: name => imports[name] ?? require(name) });
  imports["@/components/CaseStudy"] = compiledModule.exports;
  const study = { index: "1", name: "예시", subtitle: "예시", context: "팀", role: "역할", stack: [], sections: [{ heading: "Overview", blocks: [{ kind: "text", text: "프로그램 목적" }] }, { heading: "화면과 시연", blocks: [
    { kind: "screens", title: "화면 흐름", layout: "wide", items: [{ src: "/images/example.png", title: "화면", alt: "화면 설명", width: 640, height: 360 }] },
    { kind: "video", title: "시연", description: "시연 내용 설명", poster: "/images/poster.png", sources: [{ src: "/videos/demo.mp4", type: "video/mp4" }, { src: "/videos/demo.webm", type: "video/webm" }], captions: { src: "/videos/demo.vtt", srcLang: "ko", label: "한국어" } },
  ] }] };
  const html = renderToStaticMarkup(createElement(compiledModule.exports.default, { study }));
  assert.doesNotMatch(html, /<(?:details|summary)\b/);
  assert.match(html, /화면과 시연/);
  assert.equal((html.match(/<video/g) || []).length, 1);
  assert.match(html, /<h3[^>]*>화면 흐름/);
  assert.match(html, /src="\/RESUME\/images\/example.png"[^>]*loading="lazy"/);
  assert.match(html, /<video[^>]*controls=""[^>]*playsInline=""[^>]*preload="metadata"[^>]*poster="\/RESUME\/images\/poster.png"/);
  assert.doesNotMatch(html.match(/<video[^>]*>/)[0], /\s(?:autoPlay|autoplay|muted)=/);
  assert.match(html, /src="\/RESUME\/videos\/demo.mp4" type="video\/mp4"/);
  assert.match(html, /src="\/RESUME\/videos\/demo.webm" type="video\/webm"/);
  assert.match(html, /kind="captions" src="\/RESUME\/videos\/demo.vtt"/);
  assert.match(html, /시연 내용 설명/);
  study.sections[1].blocks[1].description = "시연";
  const noDuplicate = renderToStaticMarkup(createElement(compiledModule.exports.default, { study }));
  assert.equal((noDuplicate.match(/>시연<\/span>/g) || []).length, 1);
  assert.match(html, /href="\/RESUME\/videos\/demo.mp4" download=""/);
  assert.ok(html.indexOf("프로그램 목적") < html.indexOf('id="demo"'));
  const withCover = { ...study, cover: study.sections[1].blocks[0].items[0] };
  const withoutDuplicate = renderToStaticMarkup(createElement(compiledModule.exports.default, { study: withCover }));
  assert.equal((withoutDuplicate.match(/src="\/RESUME\/images\/example.png"/g) || []).length, 1);
  assert.doesNotMatch(withoutDuplicate, /<ul[^>]*><\/ul>/);
  const architecture = { src: "/images/example/architecture.svg", title: "구조도", alt: "구조도", width: 640, height: 360 };
  const architectureOnly = { ...study, cover: architecture, sections: [{ heading: "System Architecture", blocks: [{ kind: "screens", layout: "wide", items: [architecture] }] }] };
  const noRepeatedCover = renderToStaticMarkup(createElement(compiledModule.exports.default, { study: architectureOnly }));
  assert.equal((noRepeatedCover.match(/src="\/RESUME\/images\/example\/architecture.svg"/g) || []).length, 1);
  assert.doesNotMatch(noRepeatedCover, /화면과 시연 보기/);
  const withExplanation = { ...study, slug: studies[0].slug };
  const folded = renderToStaticMarkup(createElement(compiledModule.exports.default, { study: withExplanation }));
  assert.match(folded, /<details id="explanation"/);
  assert.doesNotMatch(folded.match(/<details[^>]*>/)[0], /\sopen(?:=|\s|>)/);
  assert.match(folded, /<summary[^>]*>설명<\/summary>/);
  assert.ok(folded.includes(explanations[studies[0].slug].sections[0].heading));
  assert.ok(folded.indexOf('</details>') < folded.indexOf('id="demo"'), '기존 사진과 영상은 토글 밖에 유지');
  const codeExample = { ...study, sections: [{ heading: 'Example', blocks: [{ kind: 'code', language: 'text', code: 'x < y & z' }] }] };
  const codeHtml = renderToStaticMarkup(createElement(compiledModule.exports.default, { study: codeExample }));
  assert.match(codeHtml, /<code>x &lt; y &amp; z<\/code>/);

  const listSource = readFileSync(new URL("../src/app/portfolio/page.tsx", import.meta.url), "utf8");
  const listModule = { exports: {} };
  const listCode = ts.transpileModule(listSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  runInNewContext(listCode, { module: listModule, exports: listModule.exports, require: name => imports[name] ?? require(name) });
  const list = renderToStaticMarkup(createElement(listModule.exports.default));
  assert.equal((list.match(/<article/g) || []).length, studies.length);
  assert.equal((list.match(/<img/g) || []).length, studies.length);
  assert.doesNotMatch(list, /<video|<details|전체 아키텍처와 설계 이유 →|프로젝트 상세 →/);
  assert.equal((list.match(/자세히 보기 →/g) || []).length, studies.length);
  for (const project of studies) {
    assert.equal(list.split(`href="${project.links.caseStudy}"`).length - 1, 1, project.slug);
    const overview = project.sections.find(section => section.heading === "Overview").blocks.find(block => block.kind === "text").text;
    assert.ok(list.includes(renderToStaticMarkup(overview)), `${project.slug}: 목록 소개 누락`);
    assert.ok(list.includes(renderToStaticMarkup(project.role)), `${project.slug}: 목록 역할 누락`);
    const result = project.sections.find(section => section.heading === "Results").blocks.find(block => block.kind === "text").text;
    assert.ok(list.includes(renderToStaticMarkup(result)), `${project.slug}: 기존 결과 설명 누락`);
    const metrics = project.sections.find(section => section.heading === "Results").blocks.find(block => block.kind === "metrics").items.slice(0, 4);
    for (const metric of metrics) {
      assert.ok(list.includes(renderToStaticMarkup(metric.value)), `${project.slug}: 목록 수치 누락`);
      assert.ok(list.includes(renderToStaticMarkup(metric.label)), `${project.slug}: 수치 조건 누락`);
    }
    const detail = renderToStaticMarkup(createElement(compiledModule.exports.default, { study: project }));
    for (const block of project.sections.flatMap(section => section.blocks)) {
      const text = block.kind === "text" ? [block.text] : block.kind === "list" ? block.items : block.kind === "cards" ? block.items.map(item => item.text) : [];
      for (const paragraph of text) assert.ok(detail.includes(renderToStaticMarkup(paragraph)), `${project.slug}: 상세 설명 누락`);
      if (block.kind === "text" && block.text !== overview && block.text !== result) assert.ok(!list.includes(renderToStaticMarkup(block.text)), `${project.slug}: 목록에 상세 설명 노출`);
      if (block.kind === "screens") for (const shot of block.items) assert.ok(detail.includes(`/RESUME${shot.src}`), shot.src);
      if (block.kind === "video") for (const source of block.sources) assert.ok(detail.includes(`/RESUME${source.src}`), source.src);
    }
  }
});

test("모든 프로젝트 설명에 고정 코드 근거가 있고 공개 제외 및 채용 문구가 없다", () => {
  assert.deepEqual(Object.keys(explanations).sort(), studies.map(study => study.slug).sort());
  assert.doesNotMatch(JSON.stringify(explanations), /DB Inc|DBA|자소서|면접 준비|면접 대비|제출 PT|발표 대본|3C4P|\[확인 필요\]/);
  assert.doesNotMatch(JSON.stringify(explanations['trading-coach']), /RAG|pg_trgm|similarity|V179|V180|V181|V182|25\.6|416ms/i);
  for (const study of studies) {
    const guide = explanations[study.slug];
    assert.equal(guide.repository, study.links.github);
    assert.match(guide.revision, /^[0-9a-f]{40}$/);
    assert.equal(new Set(guide.sections.map(section => section.heading)).size, guide.sections.length);
    const evidence = guide.sections.find(section => section.heading === '구현 근거');
    assert.ok(evidence);
    for (const link of evidence.blocks[0].items) assert.ok(link.href.startsWith(`${guide.repository}/blob/${guide.revision}/`));
    for (const section of guide.sections) for (const block of section.blocks) {
      if (block.kind === 'table') for (const row of block.rows) assert.equal(row.length, block.headers.length);
      if (block.kind === 'code') assert.ok(block.code && block.language);
    }
  }
});


test("동영상 자산은 MP4와 WebM 대체본 및 설명을 포함한다", () => {
  for (const study of studies) {
    for (const block of study.sections.flatMap(section => section.blocks).filter(block => block.kind === "video")) {
      assert.ok(block.title && block.description && block.sources.length);
      assert.deepEqual(block.sources.map(source => source.type), ["video/mp4", "video/webm"]);
      for (const source of block.sources) {
        assert.match(source.src, source.type === "video/mp4" ? /^\/(?:videos|portfolio-media)\/[a-zA-Z0-9_/-]+\.mp4$/ : /^\/(?:videos|portfolio-media)\/[a-zA-Z0-9_/-]+\.webm$/);
        assert.ok(["video/mp4", "video/webm"].includes(source.type));
        assert.ok(existsSync(resolve("public", source.src.slice(1))), source.src);
      }
      assert.match(block.poster, /^\/(?:images|portfolio-media)\/[a-zA-Z0-9_/-]+\.(?:png|jpe?g|webp)$/);
      assert.ok(existsSync(resolve("public", block.poster.slice(1))), block.poster);
      if (block.captions) {
        assert.match(block.captions.src, /^\/(?:videos|portfolio-media)\/[a-zA-Z0-9_/-]+\.vtt$/);
        assert.ok(block.captions.srcLang && block.captions.label);
        assert.ok(existsSync(resolve("public", block.captions.src.slice(1))), block.captions.src);
      }
    }
  }
});


test("공개 이력서는 비식별 이름을 쓰고 학력 항목을 노출하지 않는다", () => {
  assert.equal(resume.ko.name, "이력서");
  assert.equal(resume.en.name, "Developer Portfolio");
  assert.equal(resume.ko.sections.some(s => s.id === "education"), false);
  assert.equal(resume.en.sections.some(s => s.id === "education"), false);
  assert.ok(studies.some(study => study.sections.some(section => section.blocks.some(block => block.kind === "video"))));
});
