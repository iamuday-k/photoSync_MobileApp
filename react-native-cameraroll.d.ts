declare module 'react-native-cameraroll' {
  export interface Photo {
    node: {
      image: {
        uri: string;
        filename: string;
        height: number;
        width: number;
      };
    };
  }

  export function getPhotos(options: { first: number; after?: string }): Promise<{ edges: Photo[], page_info: { end_cursor: string, has_next_page: boolean } }>;
}
