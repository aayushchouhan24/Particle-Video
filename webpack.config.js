
  const path = require('path');
  const HtmlWebpackPlugin = require('html-webpack-plugin');
  const MiniCssExtractPlugin = require('mini-css-extract-plugin');
  const TerserPlugin = require('terser-webpack-plugin');
  const CopyWebpackPlugin = require('copy-webpack-plugin');
  
  const plugins = [
    new HtmlWebpackPlugin({
      template: './src/index.html',
    }),
    new MiniCssExtractPlugin({
      filename: 'styles.css',
    }),
    // VIDEO_URL=<cdn url> serves the sample clip from a CDN; then video.mp4 is not copied into dist
    new (require('webpack').DefinePlugin)({ 'process.env.VIDEO_URL': JSON.stringify(process.env.VIDEO_URL || '') }),
  ];
  
  // Check if the 'public' directory contains files
  const fs = require('fs');
  const publicDirectory = path.resolve(__dirname, 'public');
  if (fs.existsSync(publicDirectory) && fs.readdirSync(publicDirectory).length > 0) {
    plugins.push(
      new CopyWebpackPlugin({
        patterns: [
          { from: 'public', to: '', globOptions: { ignore: process.env.VIDEO_URL ? ['**/video.mp4'] : [] }, noErrorOnMissing: true },
        ],
      })
    );
  }
  
  module.exports = {
    entry: './src/index.js',
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: 'bundle.js',
      publicPath: '', // relative, so the build also runs from a sub-folder
    },
    optimization: {
      minimize: true,
      minimizer: [new TerserPlugin()],
    },
    module: {
      rules: [
        {
          test: /.(html)$/,
          use: ['html-loader'],
        },
        {
          test: /.js$/,
          exclude: /node_modules/,
          use: ['babel-loader'],
        },
        {
          test: /.css$/,
          use: [MiniCssExtractPlugin.loader, 'css-loader'],
        },
        {
          test: /.(jpg|png|gif|svg)$/,
          type: 'asset/resource',
          generator: {
            filename: 'assets/images/[hash][ext]',
          },
        },
        {
          test: /.(glsl|frag|vert)$/,
          use: ['raw-loader', 'glslify-loader'],
        },
      ],
    },
    plugins: plugins,
    devServer: {
      static: path.resolve(__dirname, 'dist'),
      port: 3005,
    },
  };  
  