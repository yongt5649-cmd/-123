import { createApp } from 'vue'
import { ElButton, ElTag } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/tag/style/css'
import 'katex/dist/katex.min.css'
import App from './App.vue'
import { router } from './router'
import './style.css'

const app = createApp(App)
app.component(ElButton.name!, ElButton)
app.component(ElTag.name!, ElTag)
app.use(router)
app.mount('#app')
