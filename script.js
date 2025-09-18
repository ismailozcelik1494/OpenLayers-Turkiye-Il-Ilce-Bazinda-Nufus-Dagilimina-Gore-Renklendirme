// Global değişkenler
let map;
let currentLayers = {
    bolgeler: null,
    iller: null,
    ilceler: null,
    mahalleler: null,
    koyler: null
};

// API konfigürasyonları
const apiConfigs = {
    github: {
        name: "GitHub Repository",
        bolgeler: "https://raw.githubusercontent.com/cihadturhan/tr-geojson/master/geo/regions.json",
        iller: "https://raw.githubusercontent.com/wmgeolab/geoBoundaries/main/releaseData/gbOpen/TUR/ADM1/geoBoundaries-TUR-ADM1.geojson",
        ilceler: "ilceler/geoboundaries-tur-adm2.geojson",
        mahalleler: "mahalleler/konya_mahalleler.geojson",
    },
    geoboundaries: {
        name: "GeoBoundaries API",
        iller: "https://www.geoboundaries.org/data/geoBoundaries-3_0_0/TUR/ADM1/geoBoundaries-TUR-ADM1.geojson",
        ilceler: "https://www.geoboundaries.org/data/geoBoundaries-3_0_0/TUR/ADM2/geoboundaries-tur-adm2.geojson",
        mahalleler: "mahalleler/konya_mahalleler.geojson",
    },
    local: {
        name: "Yerel JSON Dosyalar",
        bolgeler: "bolgeler/regions.json",
        iller: "iller/geoBoundaries-TUR-ADM1.geojson",
        ilceler: "ilceler/geoboundaries-tur-adm2.geojson",
        mahalleler: "mahalleler/konya_mahalleler.geojson",
    }
};

// Bölge renkleri
const regionColors = {
    "marmara": "#FF6B6B",
    "ege": "#4ECDC4",
    "akdeniz": "#45B7D1",
    "ic_anadolu": "#FFA07A",
    "karadeniz": "#98D8C8",
    "dogu_anadolu": "#F7DC6F",
    "guneydogu_anadolu": "#BB8FCE"
};

// İl nüfus yoğunluğu renkleri
function getProvinceColor(population) {
    if (population > 10000000) return '#8B0000'; // Çok yüksek
    if (population > 5000000) return '#DC143C';  // Yüksek
    if (population > 2000000) return '#FF6347';  // Orta-yüksek
    if (population > 1000000) return '#FFA500';  // Orta
    if (population > 500000) return '#FFD700';   // Orta-düşük
    return '#90EE90'; // Düşük
}

// Harita başlatma
function initializeMap() {
    map = L.map('map').setView([39.0, 35.0], 6);
    
    // Harita katmanı
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18
    }).addTo(map);

    console.log('Harita başlatıldı');
}

// Loading durumunu güncelleme
function updateLoadingStatus(message) {
    const statusElement = document.getElementById('loading-status');
    if (statusElement) {
        statusElement.textContent = message;
    }
    console.log('Status:', message);
}

// Loading göster/gizle
function toggleLoading(show) {
    const loading = document.getElementById('loading');
    if (show) {
        loading.classList.remove('hidden');
    } else {
        loading.classList.add('hidden');
    }
}

// Veri çekme fonksiyonu
async function fetchGeoData(url, type) {
    try {
        console.log(`Fetching ${type} from:`, url);
        updateLoadingStatus(`${type} verileri çekiliyor...`);
        
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        console.log(`${type} data loaded:`, data);
        
        if (data && (data.type === 'FeatureCollection' || data.features)) {
            return data;
        }
        throw new Error('Invalid GeoJSON format');
        
    } catch (error) {
        console.error(`Error fetching ${type}:`, error);
        throw error;
    }
}

// Bölgeleri yükleme
async function loadBolgeler(apiSource = 'github') {
    try {
        const config = apiConfigs[apiSource];
        let data;

        if (config.bolgeler) {
            data = await fetchGeoData(config.bolgeler, 'Bölgeler');
        } else {
            // Bölge verisi yoksa yerel veri oluştur
            data = createLocalRegions();
        }

        if (currentLayers.bolgeler) {
            map.removeLayer(currentLayers.bolgeler);
        }

        currentLayers.bolgeler = L.geoJSON(data, {
            style: function(feature) {
                const regionKey = getRegionKey(feature.properties.NUTS_NAME || feature.properties.NUTS_ID);
                
                return {
                    color: regionColors[regionKey] || '#95a5a6',
                    fillColor: regionColors[regionKey] || '#95a5a6',
                    weight: 3,
                    opacity: 0.8,
                    fillOpacity: 0.6
                };
            },
            onEachFeature: function(feature, layer) {
                const regionName = feature.properties.NUTS_NAME || feature.properties.NUTS_ID || 'Bilinmeyen Bölge';
                
                layer.bindPopup(`
                    <div style="text-align: center;">
                        <h5 style="color: #e30a17; margin-bottom: 0.5rem;">${regionName}</h5>
                        <p><strong>Tür:</strong> Coğrafi Bölge</p>
                        <p><strong>Alan:</strong> ${feature.properties.area || 'Bilinmiyor'}</p>
                    </div>
                `);
                
                layer.on('click', function(e) {
                    showRegionDetails(regionName, feature.properties);
                    map.fitBounds(layer.getBounds());
                });
            }
        }).addTo(map);

        updateLoadingStatus(`✅ Bölgeler başarıyla yüklendi`);
        
    } catch (error) {
        console.error('Bölgeler yüklenirken hata:', error);
        updateLoadingStatus('❌ Bölgeler yüklenemedi, yerel veri kullanılıyor');
        await loadBolgeler('local');
    }
}

// İlleri yükleme
async function loadIller(apiSource = 'github') {
    try {
        const config = apiConfigs[apiSource];
        const data = await fetchGeoData(config.iller, 'İller');

        if (currentLayers.iller) {
            map.removeLayer(currentLayers.iller);
        }

        // İl dropdown'unu doldur
        const ilSelect = document.getElementById('il-select');
        ilSelect.innerHTML = '<option value="all">Tüm İller</option>';

        currentLayers.iller = L.geoJSON(data, {
            style: function(feature) {
                const population = feature.properties.population || Math.random() * 15000000;
                return {
                    color: getProvinceColor(population),
                    fillColor: getProvinceColor(population),
                    weight: 2,
                    opacity: 0.8,
                    fillOpacity: 0.5
                };
            },
            onEachFeature: function(feature, layer) {
                const ilName = feature.properties.shapeName || feature.properties.name || 'Bilinmeyen İl';
                const population = feature.properties.population || Math.floor(Math.random() * 15000000);
                
                // Dropdown'a ekle
                const option = document.createElement('option');
                option.value = feature.properties.shapeID || ilName;
                option.textContent = ilName;
                ilSelect.appendChild(option);
                
                layer.bindPopup(`
                    <div style="text-align: center;">
                        <h5 style="color: #e30a17; margin-bottom: 0.5rem;">${ilName}</h5>
                        <p><strong>Nüfus:</strong> ${population.toLocaleString('tr-TR')}</p>
                        <p><strong>Alan:</strong> ${feature.properties.shapeID || 'Bilinmiyor'} km²</p>
                        <p><strong>Plaka Kodu:</strong> ${feature.properties.shapeISO || 'Bilinmiyor'}</p>
                    </div>
                `);
                
                layer.on('click', function(e) {
                    showProvinceDetails(ilName, feature.properties);
                    map.fitBounds(layer.getBounds());
                });
            }
        });

        if (document.getElementById('layer-iller').checked) {
            currentLayers.iller.addTo(map);
        }

        document.getElementById('il-select').disabled = false;
        updateLoadingStatus(`✅ ${data.features.length} il başarıyla yüklendi`);
    } catch (error) {
        console.error('İller yüklenirken hata:', error);
        updateLoadingStatus('❌ İller yüklenemedi');
        if (apiSource !== 'local') {
            await loadIller('local');
        }
    }
}

// İlçeleri yükleme
async function loadIlceler(apiSource = 'github') {
    try {
        const config = apiConfigs[apiSource];
        const data = await fetchGeoData(config.ilceler, 'İlçeler');

        if (currentLayers.ilceler) {
            map.removeLayer(currentLayers.ilceler);
        }

          // İlce dropdown'unu doldur
        const ilceSelect = document.getElementById('ilce-select');
        ilceSelect.innerHTML = '<option value="all">Tüm İlçeler</option>';
        
        currentLayers.ilceler = L.geoJSON(data, {
            style: function(feature) {
                const population = feature.properties.population || Math.random() * 15000000;
                return {
                    color: getProvinceColor(population),
                    fillColor: getProvinceColor(population),
                    weight: 1.5,
                    opacity: 0.8,
                    fillOpacity: 0.3
                };
            },
            onEachFeature: function(feature, layer) {
                const ilceName = feature.properties.shapeName || feature.properties.name || 'Bilinmeyen İlçe';
                const population = feature.properties.population || Math.floor(Math.random() * 15000000);
                
                // Dropdown'a ekle
                const option = document.createElement('option');
                option.value = feature.properties.shapeID || ilceName;
                option.textContent = ilceName;
                ilceSelect.appendChild(option);

                layer.bindPopup(`
                    <div style="text-align: center;">
                        <h5 style="color: #0d6efd; margin-bottom: 0.5rem;">${ilceName}</h5>
                        <p><strong>Bağlı İl:</strong> ${feature.properties.shapeGroup || 'Bilinmiyor'}</p>
                        <p><strong>Nüfus:</strong> ${population.toLocaleString('tr-TR')}</p>
                        <p><strong>Alan:</strong> ${feature.properties.shapeID || 'Bilinmiyor'} km²</p>
                    </div>
                `);
                
                layer.on('click', function(e) {
                    showDistrictDetails(ilceName, feature.properties);
                    map.fitBounds(layer.getBounds());
                });
            }
        });

        if (document.getElementById('layer-ilceler').checked) {
            currentLayers.ilceler.addTo(map);
        }

        document.getElementById('ilce-select').disabled = false;
        updateLoadingStatus(`✅ ${data.features.length} ilçe başarıyla yüklendi`);
    } catch (error) {
        console.error('İlçeler yüklenirken hata:', error);
        updateLoadingStatus('❌ İlçeler yüklenemedi');
        if (apiSource !== 'local') {
            await loadIlceler('local');
        }
    }
}



// Yerel bölge verisi oluşturma
function createLocalRegions() {
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {
                    "name": "Marmara Bölgesi",
                    "region": "marmara",
                    "area": "67,000 km²",
                    "population": "25,000,000",
                    "provinces": ["İstanbul", "Bursa", "Kocaeli", "Balıkesir", "Tekirdağ", "Çanakkale", "Edirne", "Kırklareli", "Bilecik", "Sakarya", "Yalova"]
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[
                        [26.0, 42.0], [31.0, 42.0], [31.0, 40.0], [26.0, 40.0], [26.0, 42.0]
                    ]]
                }
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Ege Bölgesi",
                    "region": "ege",
                    "area": "85,000 km²",
                    "population": "10,000,000",
                    "provinces": ["İzmir", "Manisa", "Aydın", "Denizli", "Muğla", "Uşak", "Kütahya", "Afyonkarahisar"]
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[
                        [26.0, 40.0], [31.0, 40.0], [31.0, 36.5], [26.0, 36.5], [26.0, 40.0]
                    ]]
                }
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Akdeniz Bölgesi",
                    "region": "akdeniz",
                    "area": "90,000 km²",
                    "population": "12,000,000",
                    "provinces": ["Antalya", "Mersin", "Adana", "Hatay", "Kahramanmaraş", "Osmaniye", "Isparta", "Burdur"]
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[
                        [28.0, 38.0], [37.0, 38.0], [37.0, 35.8], [28.0, 35.8], [28.0, 38.0]
                    ]]
                }
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "İç Anadolu Bölgesi",
                    "region": "ic_anadolu",
                    "area": "150,000 km²",
                    "population": "12,000,000",
                    "provinces": ["Ankara", "Konya", "Kayseri", "Eskişehir", "Sivas", "Yozgat", "Kırıkkale", "Kırşehir", "Nevşehir", "Niğde", "Aksaray", "Karaman", "Çankırı"]
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[
                        [31.0, 41.0], [38.0, 41.0], [38.0, 37.0], [31.0, 37.0], [31.0, 41.0]
                    ]]
                }
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Karadeniz Bölgesi",
                    "region": "karadeniz",
                    "area": "140,000 km²",
                    "population": "8,000,000",
                    "provinces": ["Samsun", "Trabzon", "Ordu", "Giresun", "Rize", "Artvin", "Gümüşhane", "Bayburt", "Tokat", "Amasya", "Çorum", "Sinop", "Kastamonu", "Zonguldak", "Bartın", "Karabük", "Bolu", "Düzce"]
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[
                        [31.0, 42.0], [42.0, 42.0], [42.0, 40.0], [31.0, 40.0], [31.0, 42.0]
                    ]]
                }
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Doğu Anadolu Bölgesi",
                    "region": "dogu_anadolu",
                    "area": "170,000 km²",
                    "population": "6,000,000",
                    "provinces": ["Erzurum", "Kars", "Ardahan", "Iğdır", "Ağrı", "Muş", "Bitlis", "Van", "Hakkari", "Elazığ", "Tunceli", "Bingöl", "Erzincan", "Malatya"]
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[
                        [38.0, 42.0], [44.8, 42.0], [44.8, 37.0], [38.0, 37.0], [38.0, 42.0]
                    ]]
                }
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Güneydoğu Anadolu Bölgesi",
                    "region": "guneydogu_anadolu",
                    "area": "75,000 km²",
                    "population": "9,000,000",
                    "provinces": ["Gaziantep", "Şanlıurfa", "Diyarbakır", "Mardin", "Batman", "Şırnak", "Siirt", "Kilis", "Adıyaman"]
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[
                        [37.0, 38.0], [42.0, 38.0], [42.0, 36.0], [37.0, 36.0], [37.0, 38.0]
                    ]]
                }
            }
        ]
    };
}

async function loadMahalleler(apiSource = 'github') {
    try {
        const config = apiConfigs[apiSource];
        const data = await fetchGeoData(config.mahalleler, 'Mahalleler');

        if (currentLayers.mahalleler) {
            map.removeLayer(currentLayers.mahalleler);
        }

        // Mahalle dropdown'unu doldur
        const mahalleSelect = document.getElementById('mahalle-select');
        mahalleSelect.innerHTML = '<option value="all">Tüm Mahalleler</option>';
        
        currentLayers.mahalleler = L.geoJSON(data, {
            style: function() {
                return {
                    color: '#90EE90',
                    fillColor: '#90EE90',
                    weight: 1.5,
                    opacity: 0.8,
                    fillOpacity: 0.3
                };
            },
            onEachFeature: function(feature, layer) {
                
                const mahalleName = feature.properties.MAHAL_ADI || 'Bilinmeyen Mahalle';
                
                // Dropdown'a ekle
                const option = document.createElement('option');
                option.value = feature.properties.MAHAL_ADI || mahalleName;
                option.textContent = mahalleName;
                mahalleSelect.appendChild(option);

                layer.bindPopup(`
                    <div style="text-align: center;">
                        <h5 style="color: #0d6efd; margin-bottom: 0.5rem;">${mahalleName}</h5>
                        <p><strong>Bağlı İlçe:</strong> ${feature.properties.ILCE || 'Bilinmiyor'}</p>
                        <p><strong>Mahalle Adı:</strong> ${feature.properties.MAHAL_ADI}</p>
                        <p><strong>Durum:</strong> ${feature.properties.TUVALET_DURUM || 'Bilinmiyor'}</p>
                        <p><strong>Tipi:</strong> ${feature.properties.TUVALET_TIP || 'Bilinmiyor'}</p>
                        <p><strong>Bakım Odası Var Mı?:</strong> ${feature.properties.BAKIM_ODASI || 'Bilinmiyor'}</p>
                        <p><strong>Hizmet Yeri:</strong> ${feature.properties.HIZMET_YERI || 'Bilinmiyor'}</p>
                    </div>
                `);
                
                layer.on('click', function(e) {
                    showDistrictDetails(mahalleName, feature.properties);
                    map.fitBounds(layer.getBounds());
                });
            }
        });

        if (document.getElementById('layer-mahalleler').checked) {
            currentLayers.mahalleler.addTo(map);
        }

        document.getElementById('mahalle-select').disabled = false;
        updateLoadingStatus(`✅ ${data.features.length} mahalle başarıyla yüklendi`);
    } catch (error) {
        console.error('Mahalleler yüklenirken hata:', error);
        updateLoadingStatus('❌ Mahalleler yüklenemedi');
        if (apiSource !== 'local') {
            await loadMahalleler('local');
        }
    }
}

// Bölge anahtarı belirleme
function getRegionKey(name) {
    const normalizedName = name.toLowerCase().replace(' bölgesi', '').trim();
    
    if (normalizedName.includes('marmara')) return 'marmara';
    if (normalizedName.includes('ege')) return 'ege';
    if (normalizedName.includes('akdeniz')) return 'akdeniz';
    if (normalizedName.includes('iç anadolu') || normalizedName.includes('ic anadolu')) return 'ic_anadolu';
    if (normalizedName.includes('karadeniz')) return 'karadeniz';
    if (normalizedName.includes('doğu anadolu') || normalizedName.includes('dogu anadolu')) return 'dogu_anadolu';
    if (normalizedName.includes('güneydoğu') || normalizedName.includes('guneydogu anadolu')) return 'guneydogu_anadolu';
    
    return 'unknown';
}

// Bölge detaylarını gösterme
function showRegionDetails(regionName, properties) {
    const detailsContainer = document.getElementById('region-details');
    
    const regionData = {
        "Marmara Bölgesi": {
            climate: "Akdeniz ve Karadeniz iklimi geçiş kuşağı",
            economy: "Sanayi, ticaret, finans merkezi",
            major_cities: "İstanbul, Bursa, Kocaeli",
            characteristics: "Türkiye'nin en gelişmiş ve kalabalık bölgesi",
            natural_resources: "Mermer, doğalgaz, kömür"
        },
        "Ege Bölgesi": {
            climate: "Akdeniz iklimi",
            economy: "Tarım, turizm, tekstil",
            major_cities: "İzmir, Denizli, Manisa",
            characteristics: "Zeytinlik ve bağcılık bölgesi",
            natural_resources: "Mermer, tuz, bor"
        }
        // Diğer bölgeler için benzer veriler eklenebilir
    };

    const info = regionData[regionName] || {};
    
    detailsContainer.innerHTML = `
        <div class="region-detail-card">
            <h4 style="color: #e30a17; border-bottom: 2px solid #e30a17; padding-bottom: 0.5rem;">
                ${regionName}
            </h4>
            <table class="info-table">
                <tr><th>Alan</th><td>${properties.area || 'Bilinmiyor'}</td></tr>
                <tr><th>Nüfus</th><td>${properties.population || 'Bilinmiyor'}</td></tr>
                <tr><th>İklim</th><td>${info.climate || 'Karasal/Akdeniz'}</td></tr>
                <tr><th>Ekonomi</th><td>${info.economy || 'Karma ekonomi'}</td></tr>
                <tr><th>Büyük Şehirler</th><td>${info.major_cities || 'Çeşitli'}</td></tr>
                <tr><th>Özellikler</th><td>${info.characteristics || 'Türkiye coğrafyasının önemli parçası'}</td></tr>
                <tr><th>Doğal Kaynaklar</th><td>${info.natural_resources || 'Çeşitli'}</td></tr>
            </table>
            ${properties.provinces ? `
                <div class="mt-3">
                    <h6>İller (${properties.provinces.length})</h6>
                    <div class="province-list">
                        ${properties.provinces.map(il => `<span class="badge bg-secondary me-1 mb-1">${il}</span>`).join('')}
                    </div>
                </div>
            ` : ''}
        </div>
    `;
}

// İl detaylarını gösterme
function showProvinceDetails(ilName, properties) {
    const detailsContainer = document.getElementById('region-details');
    const population = properties.population || Math.random() * 15000000;

    detailsContainer.innerHTML = `
        <div class="region-detail-card">
            <h4 style="color: #e30a17; border-bottom: 2px solid #e30a17; padding-bottom: 0.5rem;">
                ${ilName}
            </h4>
            <table class="info-table">
                <tr><th>Plaka Kodu</th><td>${properties.shapeISO || 'Bilinmiyor'}</td></tr>
                <tr><th>Alan</th><td>${properties.shapeID || 'Bilinmiyor'} km²</td></tr>
                <tr><th>Nüfus</th><td>${population?.toLocaleString('tr-TR') || 'Bilinmiyor'}</td></tr>
                <tr><th>Bölge</th><td>${properties.shapeGroup || 'Bilinmiyor'}</td></tr>
                <tr><th>Tip</th><td>İl</td></tr>
            </table>
        </div>
    `;
}

// İlçe detaylarını gösterme
function showDistrictDetails(ilceName, properties) {
    const detailsContainer = document.getElementById('region-details');
    const population = properties.population || Math.random() * 15000000;
    
    detailsContainer.innerHTML = `
        <div class="region-detail-card">
            <h4 style="color: #0d6efd; border-bottom: 2px solid #0d6efd; padding-bottom: 0.5rem;">
                ${ilceName}
            </h4>
            <table class="info-table">
                <tr><th>Bağlı İl</th><td>${properties.shapeGroup || 'Bilinmiyor'}</td></tr>
                <tr><th>Nüfus</th><td>${population?.toLocaleString('tr-TR') || 'Bilinmiyor'}</td></tr>
                <tr><th>Alan</th><td>${properties.shapeID || 'Bilinmiyor'} km²</td></tr>
                <tr><th>Tip</th><td>İlçe</td></tr>
            </table>
        </div>
    `;
}

// Mahalle detaylarını gösterme
function showDistrictDetails(mahalleName, properties) {
    const detailsContainer = document.getElementById('region-details');
    const population = properties.population || Math.random() * 15000000;
    
    detailsContainer.innerHTML = `
        <div class="region-detail-card">
            <h4 style="color: #0d6efd; border-bottom: 2px solid #0d6efd; padding-bottom: 0.5rem;">
                ${mahalleName}
            </h4>
            <table class="info-table">
                <tr><th>Bağlı İl</th><td>${properties.shapeGroup || 'Bilinmiyor'}</td></tr>
                <tr><th>Nüfus</th><td>${population?.toLocaleString('tr-TR') || 'Bilinmiyor'}</td></tr>
                <tr><th>Alan</th><td>${properties.shapeID || 'Bilinmiyor'} km²</td></tr>
                <tr><th>Tip</th><td>Mahalle</td></tr>
            </table>
        </div>
    `;
}

// API değiştirme
function switchAPI() {
    const apiSelect = document.getElementById('api-source');
    const selectedAPI = apiSelect.value;
    
    toggleLoading(true);
    updateLoadingStatus(`${apiConfigs[selectedAPI].name} kaynağına geçiliyor...`);
    
    // Mevcut katmanları temizle
    Object.values(currentLayers).forEach(layer => {
        if (layer && map.hasLayer(layer)) {
            map.removeLayer(layer);
        }
    });
    
    // Yeni API ile verileri yükle
    loadAllData(selectedAPI);
}

// Tüm verileri yükleme
async function loadAllData(apiSource = 'github') {
    try {
        await loadBolgeler(apiSource);
        await loadIller(apiSource);
        await loadIlceler(apiSource);
        await loadMahalleler(apiSource);
        
        updateLoadingStatus('✅ Tüm veriler başarıyla yüklendi!');
        
        setTimeout(() => {
            toggleLoading(false);
        }, 1000);
        
    } catch (error) {
        console.error('Veri yükleme hatası:', error);
        updateLoadingStatus('❌ Veriler yüklenirken hata oluştu');
        
        setTimeout(() => {
            toggleLoading(false);
        }, 2000);
    }
}

// Event listeners
function setupEventListeners() {
    // Katman toggle'ları
    document.getElementById('layer-bolgeler').addEventListener('change', function(e) {
        if (e.target.checked) {
            if (currentLayers.bolgeler) currentLayers.bolgeler.addTo(map);
        } else {
            if (currentLayers.bolgeler) map.removeLayer(currentLayers.bolgeler);
        }
    });

    document.getElementById('layer-iller').addEventListener('change', function(e) {
        if (e.target.checked) {
            if (currentLayers.iller) currentLayers.iller.addTo(map);
        } else {
            if (currentLayers.iller) map.removeLayer(currentLayers.iller);
        }
    });

    document.getElementById('layer-ilceler').addEventListener('change', function(e) {
        if (e.target.checked) {
            if (currentLayers.ilceler) currentLayers.ilceler.addTo(map);
        } else {
            if (currentLayers.ilceler) map.removeLayer(currentLayers.ilceler);
        }
    });

    document.getElementById('layer-mahalleler').addEventListener('change', function(e) {
        if (e.target.checked) {
            if (currentLayers.mahalleler) currentLayers.mahalleler.addTo(map);
        } else {
            if (currentLayers.mahalleler) map.removeLayer(currentLayers.mahalleler);
        }
    });

    // Görünümü sıfırlama
    document.getElementById('reset-view').addEventListener('click', function() {
        map.setView([39.0, 35.0], 6);
        
        // Detay panelini sıfırla
        document.getElementById('region-details').innerHTML = `
            <p style="text-align: center; color: #7f8c8d; padding: 2rem;">
                Haritada bir bölgeye tıklayın ve detayları görün
            </p>
        `;
    });

    // Bölge seçimi
    document.getElementById('bolge-select').addEventListener('change', function(e) {
        const selectedRegion = e.target.value;
        
        if (selectedRegion !== 'all' && currentLayers.bolgeler) {
            currentLayers.bolgeler.eachLayer(function(layer) {
                const feature = layer.feature;
                const regionKey = getRegionKey(feature.properties.NUTS_NAME || feature.properties.NUTS_ID);
                
                if (regionKey === selectedRegion) {
                    map.fitBounds(layer.getBounds());
                    layer.openPopup();
                }
            });
        }
    });
}

// Ana başlatma fonksiyonu
async function initialize() {
    try {
        updateLoadingStatus('Harita başlatılıyor...');
        toggleLoading(true);
        
        initializeMap();
        setupEventListeners();
        
        await loadAllData('github');
        
    } catch (error) {
        console.error('Başlatma hatası:', error);
        updateLoadingStatus('❌ Uygulama başlatılırken hata oluştu');
        
        setTimeout(() => {
            toggleLoading(false);
        }, 2000);
    }
}

// Sayfa yüklendiğinde başlat
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
} else {
    initialize();
}

// Global fonksiyonlar
window.switchAPI = switchAPI;