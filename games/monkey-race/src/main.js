import './controls.js'
import { loop, resize } from './draw.js'
import { berek } from './player.js'
import { pause, resume } from './race.js'
import { show } from './screens.js'

berek.onPause(pause)
berek.onResume(resume)
addEventListener('resize', resize)
resize()
show('menu')
requestAnimationFrame(loop)
