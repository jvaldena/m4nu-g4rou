// Broker MQTT local pour tester sans VPS : npm i aedes@0.51 websocket-stream && node dev/broker.js
// Puis : cd site && python3 -m http.server 8080 → http://localhost:8080/?broker=ws://localhost:8888
const aedes=require('aedes')();const http=require('http');const ws=require('websocket-stream');
const s=http.createServer();ws.createServer({server:s},aedes.handle);s.listen(8888,()=>console.log('Broker MQTT WebSocket sur ws://localhost:8888'));
