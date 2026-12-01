// Images from a Project's image folder (./images.ts), processed by the site's
// image service (Astro's, sharp by default) and served from the built site:
// /projects/<id>/images/<file>.webp, resized to at most SITE_IMAGE_WIDTH.
// An SVG is served as it is, at /projects/<id>/images/<file>.
//
// The page asks siteImage() for what goes in <img>; the route
// src/pages/projects/[id]/images/[file].ts writes the files with
// processedImage(). Both work from the same file names, so they agree.
import { getConfiguredImageService, imageConfig } from 'astro:assets';
import { imageMetadata } from 'astro/assets/utils';
import type { LocalImageService } from 'astro';
import { readBuildConfig } from '../config.ts';
import { readProjectImage } from './images.ts';

/** The widest a processed image is served, in pixels: room for a full-width card on a 2× screen. */
export const SITE_IMAGE_WIDTH = 1200;

export interface SiteImage {
  src: string;
  width: number;
  height: number;
}

const isSvg = (file: string) => /\.svg$/i.test(file);

/** Where an image from the folder is served, relative to /projects/<id>/images/. */
export const servedName = (file: string) => (isSvg(file) ? file : `${file}.webp`);

const imageBytes = (projectId: string, file: string) => readProjectImage(readBuildConfig().contentRoot, projectId, file);

async function servedSize(bytes: Buffer, file: string): Promise<{ width: number; height: number }> {
  const { width, height } = await imageMetadata(bytes, file);
  if (isSvg(file) || width <= SITE_IMAGE_WIDTH) return { width, height };
  return { width: SITE_IMAGE_WIDTH, height: Math.round((height * SITE_IMAGE_WIDTH) / width) };
}

/** What a page puts in <img> for an image in a Project's folder. */
export async function siteImage(projectId: string, file: string): Promise<SiteImage> {
  const size = await servedSize(await imageBytes(projectId, file), file);
  return { src: `/projects/${projectId}/images/${servedName(file)}`, ...size };
}

/** The bytes served for an image in a Project's folder. */
export async function processedImage(projectId: string, file: string): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = await imageBytes(projectId, file);
  if (isSvg(file)) return new Uint8Array(bytes);
  const { width, height } = await servedSize(bytes, file);
  const service = (await getConfiguredImageService()) as LocalImageService;
  const { data } = await service.transform(bytes, { src: file, width, height, format: 'webp' }, imageConfig);
  return new Uint8Array(data);
}
