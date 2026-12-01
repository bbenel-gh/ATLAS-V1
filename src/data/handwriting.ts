import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import {
  base64Bytes,
  cacheImagesToDelete,
  fitLongSide,
  HANDWRITING_MAX_BYTES,
  interpretReadReply,
  nextQuality,
  type ReadResult,
} from '@/domain/handwriting';

import { postAiFunction } from './aiClient';
import { signedInUserId, withTimeout } from './pupilAuth';
import { supabase } from './supabase';

/**
 * Photo of handwriting on the phone (runbook S40; rules in
 * src/domain/handwriting.ts; D-78).
 *
 * Where a photo can be, and when it goes:
 * - The camera writes into the app's own cache folder (ImagePicker/), never
 *   the gallery: launchCameraAsync is not asked to save, and the app has no
 *   photo-library permission at all.
 * - The resizer writes into the cache too (ImageManipulator/).
 * - Both files are deleted as soon as the text is confirmed, a new photo is
 *   taken, or the pupil leaves the answer (forgetPhotos), and every image left
 *   in those folders is deleted when the app starts (sweepPhotoCache).
 * - The picture goes to ai-read-handwriting as base64 in the request body,
 *   never to Supabase Storage; the server keeps only its size and hash.
 */

export type Photo = { base64: string; files: string[] };

/** The admin switch (D-78). Offline or not readable: off, so the option is hidden (rule 5). */
export async function fetchHandwritingEnabled(): Promise<boolean> {
  try {
    const r = await withTimeout((signal) => supabase.rpc('handwriting_enabled').abortSignal(signal));
    return !r.error && r.data === true;
  } catch {
    return false;
  }
}

function remove(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Already gone, or not ours: nothing to keep.
  }
}

/** Deletes the files of a photo. Safe to call twice. */
export function forgetPhotos(files: readonly string[]): void {
  for (const uri of files) remove(uri);
}

/** At start-up: every image the camera or the resizer left behind (an app killed mid-photo). */
export function sweepPhotoCache(): void {
  try {
    const root = Paths.cache.uri.endsWith('/') ? Paths.cache.uri : `${Paths.cache.uri}/`;
    const found: string[] = [];
    for (const name of ['ImagePicker', 'ImageManipulator']) {
      const dir = new Directory(Paths.cache, name);
      if (!dir.exists) continue;
      for (const entry of dir.list()) if (entry instanceof File) found.push(entry.uri);
    }
    forgetPhotos(cacheImagesToDelete(root, found));
  } catch (e) {
    console.warn('sweepPhotoCache failed', e);
  }
}

export type TakeResult = { kind: 'photo'; photo: Photo } | { kind: 'cancelled' } | { kind: 'noCamera' } | { kind: 'tooBig' };

/** One photo from the camera, resized to 1280 px and made smaller until it is under 400 KB. */
export async function takeHandwritingPhoto(): Promise<TakeResult> {
  const files: string[] = [];
  try {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { kind: 'noCamera' };
    const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false, base64: false, allowsEditing: false });
    if (shot.canceled || !shot.assets[0]) return { kind: 'cancelled' };
    const asset = shot.assets[0];
    files.push(asset.uri);
    const size = fitLongSide(asset.width, asset.height);
    const image = await ImageManipulator.manipulate(asset.uri).resize(size).renderAsync();
    for (let q = nextQuality(null); q !== null; q = nextQuality(q)) {
      const saved = await image.saveAsync({ compress: q, format: SaveFormat.JPEG, base64: true });
      files.push(saved.uri);
      if (saved.base64 && base64Bytes(saved.base64) <= HANDWRITING_MAX_BYTES) return { kind: 'photo', photo: { base64: saved.base64, files } };
    }
    forgetPhotos(files);
    return { kind: 'tooBig' };
  } catch (e) {
    console.warn('takeHandwritingPhoto failed', e);
    forgetPhotos(files);
    return { kind: 'noCamera' };
  }
}

/** Sends the photo to ai-read-handwriting. Anything unexpected reads as "type instead" (rule 5). */
export async function readHandwriting(r: {
  photo: Photo;
  segmentCode: string;
  questionId: string;
  field: 'answer' | 'reason';
}): Promise<ReadResult> {
  try {
    const userId = await signedInUserId();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!userId || !token) return { kind: 'typeInstead' };
    const pupil = await withTimeout((signal) => supabase.from('pupils').select('id').eq('user_id', userId).abortSignal(signal).maybeSingle());
    if (pupil.error || !pupil.data) return { kind: 'typeInstead' };
    const res = await postAiFunction('ai-read-handwriting', token, {
      pupil_id: pupil.data.id,
      segment_code: r.segmentCode,
      question_id: r.questionId,
      field: r.field,
      image_base64: r.photo.base64,
      media_type: 'image/jpeg',
    });
    return res.kind === 'offline' ? { kind: 'typeInstead' } : interpretReadReply(res.status, res.body);
  } catch {
    return { kind: 'typeInstead' };
  }
}
