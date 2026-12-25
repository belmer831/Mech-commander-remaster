import { BastionField } from './bastionField';
import * as cels from './reactorCel';
import { studyAtlas, STUDY_CELL } from './reactorStudies';

// Keep the reference version replayable without shipping its two explosion
// atlases to the live-volume preview.
export class BastionV6 extends BastionField {
  protected frames=cels;
  preload() {
    super.preload();
    this.load.spritesheet('reactor-cel',cels.celAtlas,{frameWidth:cels.CEL_W,frameHeight:cels.CEL_H});
    this.load.spritesheet('reactor-studies',studyAtlas,{frameWidth:STUDY_CELL,frameHeight:STUDY_CELL});
  }
}
