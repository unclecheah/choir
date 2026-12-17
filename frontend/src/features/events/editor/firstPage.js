import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function firstPage(url, signal) {
	const task = getDocument({ url, disableAutoFetch: true, disableStream: true, useWasm: false });
	const cancel = () => void task.destroy();
	signal.addEventListener('abort', cancel, { once: true });
	try {
		const documentPdf = await task.promise;
		const page = await documentPdf.getPage(1);
		const size = page.getViewport({ scale: 1 });
		const viewport = page.getViewport({ scale: Math.min(720 / size.width, 960 / size.height) });
		const canvas = document.createElement('canvas');
		canvas.width = Math.ceil(viewport.width);
		canvas.height = Math.ceil(viewport.height);
		await page.render({ canvas, viewport }).promise;
		return canvas;
	} finally {
		signal.removeEventListener('abort', cancel);
		if (!signal.aborted) await task.destroy();
	}
}
