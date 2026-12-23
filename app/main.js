import { MusicService } from "./core/MusicService.js";
import { DeezerProvider } from "./providers/DeezerProvider.js";
import { ItunesProvider } from "./providers/ItunesProvider.js";
import { MusicController } from "./ui/MusicController.js";
import { MusicView } from "./ui/MusicView.js";

const service = new MusicService([new ItunesProvider(), new DeezerProvider()]);
const view = new MusicView(document);
const controller = new MusicController({
  service,
  view,
  suggestions: ["Daft Punk", "Frank Ocean", "Radiohead", "Billie Eilish", "Tame Impala"],
});

controller.init();
