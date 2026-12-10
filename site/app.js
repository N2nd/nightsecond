// Fills the download button with the newest GitHub Release.
// Without JavaScript or when the API fails, the button keeps pointing to /releases/latest.
(function () {
  var API = "https://api.github.com/repos/N2nd/nightsecond/releases/latest";

  function formatSize(bytes) {
    return Math.round(bytes / 1048576) + " MB";
  }

  function formatDate(iso) {
    return new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
  }

  fetch(API, { headers: { Accept: "application/vnd.github+json" } })
    .then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .then(function (release) {
      var exe = (release.assets || []).filter(function (a) {
        return /^Nightsecond-Setup-.*\.exe$/.test(a.name);
      })[0];
      if (!exe) return;

      var meta = release.tag_name + " · " + formatSize(exe.size) + " · " + formatDate(release.published_at) + " · Windows 10/11 x64";
      document.querySelectorAll("[data-download]").forEach(function (el) { el.href = exe.browser_download_url; });
      document.querySelectorAll("[data-notes]").forEach(function (el) { el.href = release.html_url; });
      document.querySelectorAll("[data-meta]").forEach(function (el) { el.textContent = meta; });
      document.getElementById("version-foot").textContent = "Nightsecond " + release.tag_name;

      var digest = exe.digest && exe.digest.replace(/^sha256:/, "");
      if (digest) {
        document.getElementById("hash").textContent = digest;
        document.getElementById("hash-line").hidden = false;
      }
    })
    .catch(function () {
      /* keep the static fallback link */
    });
})();
