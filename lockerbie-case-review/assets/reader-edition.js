(() => {
  const { caseScope, tcPreview, embed, present, tcFramed } = document.documentElement.dataset;
  const scope = caseScope || "";
  const casePath = "/" + scope + "/";
  const isStandalone = window.self === window.top && ![embed, present, tcFramed].includes("true");
  const isPublicCase = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scope) &&
    location.origin === "https://truecrimeworld.co.uk" && location.pathname.startsWith(casePath);
  const live = tcPreview === "false" && isPublicCase && isStandalone &&
    !document.querySelector('meta[name="robots"][content*="noindex" i]');
  window.tcReaderEdition = Object.freeze({ scope, live });
})();
