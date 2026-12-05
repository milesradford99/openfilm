// 没开 Studio 时（比如云端只用命令行），让 OpenFilm 按配音旁边的 .vtt 生成字幕轨：node captions.mjs <项目文件夹>
// 这和 Studio 自己加字幕轨是同一个函数，结果写进 captions/中文.vtt，并在 film.html 顶上加一条字幕轨。
const { syncSpeechCaptions } = await import(new URL('../../../../packages/openfilm/studio/server/caption-tracks.mjs', import.meta.url).href);
const root = process.argv[2];
if (!root) { console.error('用法：node captions.mjs <项目文件夹>'); process.exit(2); }
console.log(await syncSpeechCaptions(root, { label: '中文' }));
