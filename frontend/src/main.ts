import { createApp } from 'vue'

import App from './App.vue'
import router from './router'
import { installDeskBridge } from './api/bridge'
import './styles/global.css'

installDeskBridge()

const app = createApp(App)
app.use(router)
app.mount('#app')
