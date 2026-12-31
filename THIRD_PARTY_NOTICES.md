# Credits and redistribution

AudaCity's original source and documentation use [Apache-2.0](LICENSE). Dependencies retain their own licenses. No third-party runtime or font binaries are checked in.

| Component | Terms and use |
| --- | --- |
| React, React DOM, Scheduler | MIT · browser rendering |
| Motion, Framer Motion, motion-dom, motion-utils | MIT · transitions and animation |
| Lucide React | ISC and MIT for Feather-derived icons · retain both notices |
| Manrope via Fontsource | SIL Open Font License 1.1 · interface text |
| Yellowtail via Fontsource | Apache-2.0 · AudaCity wordmark |
| TypeScript, Playwright Core | Apache-2.0 · build and browser testing |
| esbuild, Prettier and React types | MIT · development dependencies |

[The npm lockfile](apps/host-desktop/package-lock.json) records exact versions and integrity hashes. [The build](apps/host-desktop/build.mjs) copies runtime and font licenses to `dist/` alongside the JavaScript legal comments. Keep those files with any redistributed bundle. The [Android build](apps/control-android/app/build.gradle.kts) resolves Kotlin, Compose and AndroidX separately. No Android SDK, Gradle distribution, APK or signed package is included.

## Visuals

The two scene plates in `apps/host-desktop/src/` were generated with ChatGPT for this project. They retain their provenance metadata. Coastline, Beyond Atlas and Emberfall are fictional entries. The documentation uses the project skyline with Yellowtail and Manrope, screenshots from the local showcase and an original SVG scheduling diagram. Player avatars use initials.

No commercial game art, controller models, soundtracks, recordings or game files are included. To change the sample artwork in your own build, supply your own skyline as `after-dark.png` and three equal-width scenes in one horizontal `covers.png`. Rebuild the UI. Only contribute material you have permission to share.
