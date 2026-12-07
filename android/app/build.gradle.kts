import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Upload key for Play (never committed): keystore.properties next to this project's root.
val keystoreProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "city.reclaimchennai.metro"
    compileSdk = 36

    defaultConfig {
        applicationId = "city.reclaimchennai.metro"
        minSdk = 26
        targetSdk = 36
        versionCode = 8
        versionName = "3.0.2"
        // The site the map comes from. Try a local build with -PmetroBaseUrl=http://localhost:4173 (and adb reverse).
        val base = (project.findProperty("metroBaseUrl") as String?) ?: "https://metro.reclaimchennai.city"
        buildConfigField("String", "BASE_URL", "\"$base\"")
        // Feedback goes to the site's relay, which posts it to the project's Telegram group (metro2.0 scripts/feedback_relay.py).
        buildConfigField("String", "FEEDBACK_URL", "\"${project.findProperty("feedbackUrl") ?: "$base/api/feedback"}\"")
    }

    signingConfigs {
        if (keystoreProps.isNotEmpty()) create("upload") {
            storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
            storePassword = keystoreProps.getProperty("storePassword")
            keyAlias = keystoreProps.getProperty("keyAlias")
            keyPassword = keystoreProps.getProperty("keyPassword")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (keystoreProps.isNotEmpty()) signingConfig = signingConfigs.getByName("upload")
        }
    }
    buildTypes {
        // The release build (minified, optimised, not debuggable) signed with this Mac's debug key:
        // installs over debug builds for trying on a phone; Compose runs much smoother than in debug.
        create("preview") {
            initWith(getByName("release"))
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += listOf("release")
        }
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    bundle {
        // The app switches language itself (welcome, Settings): every user needs every language's
        // strings, not only those of the phone's own locales, which is all Play would install by default.
        language { enableSplit = false }
    }
    androidResources {
        // Per-app language picker in Android 13+ settings, from res/xml/locales_config.xml.
        generateLocaleConfig = false
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.04.01")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.animation:animation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.webkit:webkit:1.13.0")
    implementation("com.caverock:androidsvg-aar:1.4")
    implementation("androidx.javascriptengine:javascriptengine:1.0.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-guava:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("androidx.browser:browser:1.8.0")
    implementation("androidx.work:work-runtime-ktx:2.10.1")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
