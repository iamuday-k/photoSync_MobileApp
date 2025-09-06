import React, { useState, useEffect } from "react";
import { View, Text, Button, StyleSheet, Alert, PermissionsAndroid, Platform } from "react-native";
import { NetworkInfo } from "react-native-network-info";
import axios from "axios";

export default function App() {
  const [wifiName, setWifiName] = useState(null);
  const [status, setStatus] = useState("Checking...");
  const [permissionGranted, setPermissionGranted] = useState(false);

  // Request Location Permission
  const requestLocationPermission = async () => {
    if (Platform.OS === "android") {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: "Location Permission Required",
            message: "We need location permission to access WiFi information",
            buttonNeutral: "Ask Me Later",
            buttonNegative: "Cancel",
            buttonPositive: "OK",
          }
        );

        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch (err) {
        console.warn("Permission request error:", err);
        return false;
      }
    } else {
      return true; // iOS: handled differently, no need to request manually
    }
  };

  // Main function to check WiFi and connect
  const checkWifiAndConnect = async () => {
    setStatus("Checking permissions...");
    const granted = await requestLocationPermission();
    setPermissionGranted(granted);

    if (!granted) {
      setStatus("Permission Denied");
      return;
    }

    setStatus("Fetching WiFi Info...");
    try {
      const ssid = await NetworkInfo.getSSID();
      setWifiName(ssid);

      if (ssid === "thunder bird 4G" || ssid === "thunder bird_5g") {
        setStatus("Connected to correct WiFi, calling server...");

        const response = await axios.get("http://192.168.29.254:8000/");

        if (response.data.success) {
          setStatus("File Created Successfully");
          Alert.alert("Success", "File Created on Server");
        } else {
          setStatus("Server responded but file creation failed");
        }
      } else {
        setStatus("Connected to wrong WiFi");
      }
    } catch (error) {
      console.error("Error:", error);
      setStatus("Failed to get WiFi or connect to server");
    }
  };

  useEffect(() => {
    checkWifiAndConnect();
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.text}>WiFi SSID: {wifiName || "Unknown"}</Text>
      <Text style={styles.text}>Status: {status}</Text>
      <Button title="Retry" onPress={checkWifiAndConnect} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f5f5f5",
    padding: 20,
  },
  text: {
    fontSize: 18,
    marginVertical: 10,
    textAlign: "center",
  },
});
