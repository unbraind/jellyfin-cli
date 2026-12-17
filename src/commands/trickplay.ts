import { Command } from 'commander';
import { createApiClient, handleError } from './utils.js';
import { formatOutput } from '../formatters/index.js';

/**
 * Builds the trickplay command tree with validated options and actions.
 * @returns - The configured Commander command tree.
 */
export function createTrickplayCommand(): Command {
  const cmd = new Command('trickplay');

  cmd
    .command('hls-url <itemId> <width>')
    .description('Print a trickplay HLS playlist URL (authenticate when fetching it)')
    .option('-f, --format <format>', 'Output format')
    .option('--media-source <id>', 'Media source ID')
    .action(async (itemId, width, options) => {
      const { client, format } = await createApiClient(options, 'url');
      try {
        const url = client.getTrickplayHlsPlaylistUrl(itemId, parseInt(width, 10), {
          mediaSourceId: options.mediaSource,
        });
        console.log(formatOutput({ url, item_id: itemId, width }, format, 'trickplay_hls_url'));
      } catch (err) {
        handleError(err, format);
      }
    });

  cmd
    .command('tile-url <itemId> <width> <index>')
    .description('Print a trickplay tile image URL (authenticate when fetching it)')
    .option('-f, --format <format>', 'Output format')
    .option('--media-source <id>', 'Media source ID')
    .action(async (itemId, width, index, options) => {
      const { client, format } = await createApiClient(options, 'url');
      try {
        const url = client.getTrickplayTileImageUrl(itemId, parseInt(width, 10), parseInt(index, 10), {
          mediaSourceId: options.mediaSource,
        });
        console.log(formatOutput({ url, item_id: itemId, width, index }, format, 'trickplay_tile_url'));
      } catch (err) {
        handleError(err, format);
      }
    });

  return cmd;
}
