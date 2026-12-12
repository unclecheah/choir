import { defineConfig } from 'vite';

const phpServer = 'http://127.0.0.1:8080';

export default defineConfig({
	publicDir: false,
	server: {
		proxy: {
			'/api/': phpServer,
			'/config.json': phpServer,
			'/data/': phpServer,
			'/images/': phpServer,
		},
	},
});
