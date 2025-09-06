import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  View, 
  Text, 
  FlatList, 
  Image, 
  StyleSheet, 
  PermissionsAndroid, 
  Platform,
  Alert 
} from 'react-native';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import axios from 'axios';
import NetInfo from '@react-native-community/netinfo';

interface PhotoAsset {
  node: {
    id: string;
    image: {
      uri: string;
      filename: string;
    };
    timestamp: number;
  };
}

export default function App() {
  const [wifiName, setWifiName] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('Checking...');
  const [uploadedUris, setUploadedUris] = useState<Set<string>>(new Set());
  const [photos, setPhotos] = useState<PhotoAsset[]>([]);
  const [after, setAfter] = useState<string | null>(null);

  const requestPermissions = async (): Promise<boolean> => {
    if (Platform.OS === 'android') {
      try {
        const androidVersion = Platform.Version;
        
        // Android 13+ uses READ_MEDIA_IMAGES
        if (androidVersion >= 33) {
          const hasPermission = await PermissionsAndroid.check('android.permission.READ_MEDIA_IMAGES');
          if (hasPermission) return true;
          
          const granted = await PermissionsAndroid.request('android.permission.READ_MEDIA_IMAGES');
          return granted === PermissionsAndroid.RESULTS.GRANTED;
        } else {
          // Android 12 and below use READ_EXTERNAL_STORAGE
          const hasPermission = await PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE
          );
          if (hasPermission) return true;

          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE
          );
          return granted === PermissionsAndroid.RESULTS.GRANTED;
        }
      } catch (err) {
        console.warn(err);
        return false;
      }
    }
    return true; // iOS handles permissions automatically
  };

  const loadUploadedUris = async () => {
    try {
      const data = await AsyncStorage.getItem('uploadedUris');
      if (data) {
        setUploadedUris(new Set(JSON.parse(data)));
      }
    } catch (error) {
      console.error('Error loading uploaded URIs:', error);
    }
  };

  const saveUploadedUris = async (uris: Set<string>) => {
    try {
      await AsyncStorage.setItem('uploadedUris', JSON.stringify([...uris]));
    } catch (error) {
      console.error('Error saving uploaded URIs:', error);
    }
  };

  const uploadImage = async (uri: string, filename: string) => {
    const formData = new FormData();
    formData.append('image', {
      uri,
      name: filename || 'photo.jpg',
      type: 'image/jpeg',
    } as any);

    try {
      const response = await axios.post('http://192.168.29.254:8000/create', formData, {
        headers: { 
          'Content-Type': 'multipart/form-data',
        },
        timeout: 15000,
      });

      if (response.data.successful) {
        const updatedSet = new Set(uploadedUris);
        updatedSet.add(uri);
        setUploadedUris(updatedSet);
        await saveUploadedUris(updatedSet);
        console.log('Successfully uploaded:', filename);
      }
    } catch (err) {
      console.error('Upload Error for', filename, ':', err);
    }
  };

  const loadMorePhotos = async () => {
    try {
      const result = await CameraRoll.getPhotos({
        first: 20,
        after: after || undefined,
        assetType: 'Photos',
      });

      if (result.page_info.has_next_page) {
        setAfter(result.page_info.end_cursor);
      }

      setPhotos((prev) => [...prev, ...result.edges]);

      // Upload new photos that haven't been uploaded yet
      result.edges.forEach((photo) => {
        const uri = photo.node.image.uri;
        const filename = photo.node.image.filename;
        if (!uploadedUris.has(uri)) {
          uploadImage(uri, filename);
        }
      });

    } catch (error) {
      console.error('Error loading photos:', error);
      setStatus('Error loading photos - Check permissions');
    }
  };

  const checkWifiAndLoad = useCallback(async () => {
    setStatus('Checking permissions...');
    const granted = await requestPermissions();
    
    if (!granted) {
      setStatus('Storage permission denied');
      Alert.alert(
        'Permission Required',
        'Please grant storage permission to access photos',
        [{ text: 'OK' }]
      );
      return;
    }

    setStatus('Checking WiFi connection...');
    try {
      const netInfoState = await NetInfo.fetch();
      const ssid = netInfoState.details?.ssid || null;
      setWifiName(ssid);

      if (ssid === 'thunder bird 4G' || ssid === 'thunder bird_5g') {
        setStatus('Connected to correct WiFi, loading photos...');
        await loadMorePhotos();
        setStatus('Ready - Auto-uploading photos');
      } else {
        setStatus(`Wrong WiFi: ${ssid || 'Unknown'}`);
      }
    } catch (error) {
      console.error('WiFi check error:', error);
      setStatus('Error checking WiFi connection');
    }
  }, [uploadedUris, after]);

  useEffect(() => {
    const initializeApp = async () => {
      await loadUploadedUris();
      await checkWifiAndLoad();
    };
    
    initializeApp();

    // Listen for network state changes
    const unsubscribe = NetInfo.addEventListener(state => {
      const ssid = state.details?.ssid || null;
      setWifiName(ssid);
      
      if (ssid === 'thunder bird 4G' || ssid === 'thunder bird_5g') {
        if (status.includes('Wrong WiFi')) {
          setStatus(autoUpload ? 'Auto-upload ON' : 'Auto-upload OFF');
        }
      } else {
        if (!status.includes('Wrong WiFi') && ssid) {
          setStatus(`Wrong WiFi: ${ssid}`);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const getStatusColor = () => {
    if (status.includes('Ready') || status.includes('correct WiFi')) return 'green';
    if (status.includes('Wrong WiFi') || status.includes('Error')) return 'red';
    return 'orange';
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.text}>WiFi: {wifiName || 'Unknown'}</Text>
        <Text style={[styles.statusText, { color: getStatusColor() }]}>
          {status}
        </Text>
        <Text style={styles.countText}>
          Photos loaded: {photos.length} | Uploaded: {uploadedUris.size}
        </Text>
      </View>

      <FlatList
        data={photos}
        keyExtractor={(item) => item.node.id}
        numColumns={3}
        onEndReached={() => {
          if ((wifiName === 'thunder bird 4G' || wifiName === 'thunder bird_5g') && autoUpload) {
            loadMorePhotos();
          }
        }}
        onEndReachedThreshold={0.5}
        contentContainerStyle={styles.flatListContent}
        renderItem={({ item }) => {
          const uri = item.node.image.uri;
          const isUploaded = uploadedUris.has(uri);
          
          return (
            <View style={styles.imageContainer}>
              <Image source={{ uri }} style={styles.image} />
              <View style={styles.iconContainer}>
                <Icon 
                  name={isUploaded ? "cloud-check" : "cloud-outline"} 
                  size={20} 
                  color={isUploaded ? 'green' : 'gray'} 
                />
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#f5f5f5' 
  },
  header: {
    backgroundColor: 'white',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  headerLeft: {
    flex: 1,
  },
  toggleButton: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    minWidth: 70,
  },
  toggleButtonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 12,
    textAlign: 'center',
  },
  text: { 
    fontSize: 16, 
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 5,
  },
  statusText: {
    fontSize: 14,
    textAlign: 'center',
    fontWeight: '500',
    marginBottom: 5,
  },
  countText: {
    fontSize: 12,
    textAlign: 'center',
    color: '#666',
  },
  flatListContent: {
    padding: 5,
  },
  imageContainer: { 
    position: 'relative', 
    margin: 3,
    flex: 1,
    maxWidth: '33%',
  },
  image: { 
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    backgroundColor: '#e0e0e0',
  },
  iconContainer: {
    position: 'absolute',
    top: 5,
    right: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 10,
    padding: 3,
  },
});