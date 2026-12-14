# CADVIEW Stable / Preview

- Stable: repository root, URL `/cadview-studio/`.
- Preview: independent published build under `/cadview-studio/preview/`.
- Preview opens the tested CAD Light P1–P4 editor by default (`preview/editor/`). The preview viewer is still available at `preview/?mode=viewer`; file/demo links remain in the viewer.
- Both links work on a GitHub Pages project site or a local static server.
- Preview has its own manifest ID, Service Worker scope, cache family and no file handler. Stable retains its existing PWA identity. The shared SIMONLATION theme is intentional.
- Switches reload the page; an opened model triggers a confirmation. Save/export work before switching. Future persistent project storage must use channel-specific keys or explicit copies.

## Publishing
Keep the Pages source on main / root (if already configured that way). Commit experimental build files only inside preview/ on main, or prepare them on a feature branch then merge only the preview changes. The existing stable assets remain untouched. Every commit to the published source can then update the preview without releasing it to the root. Do not copy the repository root recursively into preview.

When building from the external CADVIEW source repo, retain the channel switch, worker routing, separate cache prefixes and PWA IDs; regenerate the precache and change the cache revision on each build. Channel metadata records the actual source revision. If adding a nested application, give it its own scope or explicitly integrate it into the channel cache.
Run `node --test tools/channel-check.test.mjs` and the application's browser/kernel tests before publishing. The new GitHub workflow runs the static channel checks; it does not change repository Pages settings or promote anything.

GitHub Pages branch publishing may not trigger for a commit made with the workflow's built-in `GITHUB_TOKEN`. After the automated tested-build commit, a separate authenticated maintainer push may be needed to publish the new assets. Always verify the actual Pages deployment; do not treat a successful build or git push as proof of live availability.

## Promotion
Only after explicit approval: promote the tested feature changes to the stable source/build, preserving the stable manifest, cache prefix and link to preview. Run the tests on both channels and verify the live URLs. Roll back by reverting the specific published commit. Do not merge unrelated preview changes into the root. The viewer baseline and legacy v1/v2 are retained.

Preview is public, not a private or access-controlled environment. Do not upload proprietary CAD models.
