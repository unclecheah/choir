import './viewport-background.css';

export class ViewportBackground {
	constructor(image, endpoint = '/api/index.php?resource=backgrounds') {
		this.image = image;
		this.endpoint = endpoint;
	}

	async showRandom() {
		try {
			const response = await fetch(this.endpoint);
			if (!response.ok) {
				return;
			}

			const { images } = await response.json();
			if (!Array.isArray(images) || images.length === 0) {
				return;
			}

			const index = Math.floor(Math.random() * images.length);
			this.image.src = images[index];
			await this.image.decode();
			this.image.hidden = false;
		} catch {
			this.image.hidden = true;
		}
	}
}
