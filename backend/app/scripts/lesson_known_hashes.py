"""SHA-256 of every earlier text of each course lesson that shipped with the app.

A lesson stored in the database is replaced by the current Markdown file only
while its text is still one of these shipped versions. A lesson a teacher edited
matches none of them and is therefore never overwritten.

Generated from the git history of origin/main (see lesson_upgrade.py); do not edit by hand.
"""

KNOWN_DRAFT_HASHES: dict[str, tuple[str, ...]] = {
    "ai_course/01_start.md": (
        "3c4d83478387e745c2775075c158d014348ee58cb4ca0ebdd5f9ac9817596133",
    ),
    "ai_course/02_train_test.md": (
        "e54d8e43f274f55f65f6921c37b629c882d2391547e670c2def9e41143901b72",
    ),
    "ai_course/03_linear.md": (
        "8d4d3809ef029e6eee7cab58b35b43a389b37d756108497b0231ee5d1d6ca86f",
    ),
    "ai_course/04_multiple_co2.md": (
        "d8c18a221175d43f2c75ba94f62f5dbb92e8e7274965ba10eefe2c4599192031",
    ),
    "ai_course/05_gradient.md": (
        "f96573df70d76158f2a5db50579f890c00c5c03522b8e76d23c8bad1c30bfd42",
    ),
    "ai_course/06_three_ways.md": (
        "6b41dfc7148d4eb499a2b732baf4a4c06dab5d41a29e85c3fd71ab4bbce5f6e9",
    ),
    "ai_course/07_pla.md": (
        "1208d8067bd2694c6df454363516d15ec47b45d8a8e58b6ed9d60129b12d11d9",
    ),
    "ai_course/08_pla_practice.md": (
        "3be87400b028d1ffa2dd20f31f3a535dc2f173076f41241af97f33002cdcef04",
    ),
    "ai_course/09_logistic.md": (
        "e32715331fc671d098ccde59fefb3d6e644f8658ea113fa57288774836dcd31a",
    ),
    "ai_course/10_logistic_practice.md": (
        "628ee30fbe043b7cfb0b977aff3e6af162e61696b663e054f664f54d74139e49",
    ),
    "ai_course/11_logistic_evaluation.md": (
        "c1fb1ba31b7439468d72225300b4a852f554fa4212eae474d18e5a02357571b1",
    ),
    "ai_course/12_roadmap.md": (
        "a1315b405ee159e52f0c12e718c32a16247d66fb6813395d41bf5577bfb89f56",
        "469e625012a70d43b512885289801f48b9c833654be1909c205792fcb764702b",
        "87c6816f45966b20895cf0ace1dc72e40ba2f990a2604ff5cdd77e269b057e7a",
    ),
    "ai_course/13_bfs_dfs.md": (
        "b48e38b27d39da81440f8c7ff6c6ee2807e3a17cd24f761d783e6a9305cbfc9c",
    ),
    "ai_course/14_heuristic_astar.md": (
        "4d33e2b3d87ff1b3d0dd08a8461197352d3872c9462f123f43db7f66bce7cf58",
    ),
    "ai_course/15_game_search.md": (
        "3df2a40eed110cb5a7e90602216bcf17521db92b786eafaf3e564e13926ac6c9",
    ),
    "ai_course/16_csp.md": (
        "276424d2f1ef10cb2e1587cfc8f6d4279221913823ccc881faa494a210dae471",
    ),
    "ai_course/17_kmeans.md": (
        "04cdd8f67ecf3631b04d2194fc641a84cf15682a859962ebb6ba6806c1fe02eb",
    ),
    "ai_course/18_softmax.md": (
        "24df463c59fc623b7c04d3556ccdc3f10c4cc2c27d85ad9fe6f9bfff0fa00666",
    ),
    "ai_course/19_mlp.md": (
        "4d4c2d16e8bfc78c4ab2de13d45b911b04d9b427c16a465cad3c54eb2bbee97b",
    ),
    "ai_course/20_ml_algorithm_families.md": (
        "bb3e8b88709580b67abd44d357a2cf08038ed138702b215ac171b1c3a68704b9",
        "2718ffd807416122cb55901551003cb9f029384ea53ab9ebbfc04e1ebb2cf841",
    ),
    "ai_course/21_kmeans_applications.md": (
        "a4154ffc57c8351279e5a0928277fc45b8e877c9276dd479fd1193c2d90d0c53",
        "c441263ffae00b7a40ada9219050de6544afb1fae0da25576368b1393f88574d",
    ),
    "ai_course/22_knn.md": (
        "71ca9791aee9a01a2f4d6b77966c78c45ccb8027b1e35342735fa5be78286df3",
        "7e35927203aaaed4012fd314ed9f8d991b57e462c60d11409f8d5e8e2aeb00a0",
    ),
    "ai_course/23_feature_engineering.md": (
        "cea259d4e0999550a76f9faabcbe4c317dd71fad1e37a1ef939a845776a69b45",
        "6b2d54840603bf3a2dde52dcc686255e6c7917d214afd657b71bfa5a25876015",
    ),
    "ai_course/24_binary_classifiers.md": (
        "650263398c1d06ca9212fea7b0aaf7b009a8bef9f60104cc0ef1350414afe633",
        "cb4d0d9c59f1d2b6a0ada4e796ced2946e38c3f33f4882e0f51ed62d522c68b3",
    ),
    "ai_course/25_overfitting.md": (
        "5eaec313e9ec219191228452a03001bf632791c1b5c712aa574e48ec9e592df3",
        "0a19d6eb848afa2795c2573a07a6f59779b010f587b4cc9266041f08c58dbc61",
    ),
    "ai_course/26_convex_sets_functions.md": (
        "78a8f771362526c9049dd5d46460932c9f90b141bfc110830a041ae27160be46",
        "f8b58d89db27a9794a8806e8b2a139340908fed66abef0d4c9a1c62cd80750e6",
    ),
    "ai_course/27_convex_optimization.md": (
        "57bcb13e634a06b57775ada8bffae28aca9d3f07a17c5963e890f9ddccd4f247",
        "18775d9592e07c2ef64e2b44c73c77833715cc53b8dc3d9821bd3ac7868f0945",
    ),
    "ai_course/28_duality.md": (
        "c916771e43a660c6d26be3708a9b346b6c1302188398e5eaf8216ad59b4a2261",
        "56312a8d5bbee0a1aa3826fef28e27c3f6a66aeed7c7128429f355c6b7548265",
    ),
    "ai_course/29_svm.md": (
        "588943d08f9f1aa53be44dae4915cd13822d0d72200144824b2f714693b1d26f",
        "2be59d10cd982561e4a523430cf678c961244614072d5564e68f9daec9c76d2e",
    ),
    "ai_course/30_soft_margin_svm.md": (
        "af09a514f89ac1cc0d0d18c423f8af6e3a24c3751b35a0d2db91bb445254b252",
        "f267acc235247f2c03960f3f55dfc816d21384304bb2299efa5e19e9125a9b8f",
    ),
    "ai_course/31_kernel_svm.md": (
        "f465e0d544e1fae9f3ffbc3ee17b6fc4a3e01fc4fa9ad7ba8815b2c71a508838",
        "410b15fc463addc45479418e902120258031aaed5f34b84bbca0cbe7b9d4cbc1",
    ),
    "ai_course/32_multiclass_svm.md": (
        "f985787cf59b5c998c6dd99f790738a673f7f534896049f17eebff0b30bfc3e3",
        "4c871666fdd6906b4259eba219b07f64cf9036666ba242a25229c8cb7fc194b3",
    ),
    "ai_course/33_content_recommenders.md": (
        "355281be993f493c594e438fd18d93cb0288fe360a9114aae90981f07d26ddfd",
        "83148b55f3c2a1fbc41bf67d8f5a1b8f2a67b718ca2efa844a6f87b26c932c11",
    ),
    "ai_course/34_neighborhood_cf.md": (
        "9f80b6f4e82d960c2e2e70882a6f084abf291a6a69b51dc748f8e28ec1a6f2bd",
        "7fa8bbd562dced0d862eaab2c204adaee9911254d1c576a7f247bc6d98d0b360",
    ),
    "ai_course/35_matrix_factorization.md": (
        "ded18f5fd191e01d243a5a61988bd7f82d2225071913648e686a25474f63eaf9",
        "0b472366779d34a4e8c3fc12bfaa6053d6fecd41cbc0e7b1d3af3c35ad87b4b3",
    ),
    "ai_course/36_svd.md": (
        "c03377a94e4326dbf5950af3d0f4286f4ed02939a87af0febf9cb03dd8ebc459",
        "cb614e35b31edf0d62eb468daf72f140befc4f0e4897eb3eb22cd16bdbe7b5f0",
    ),
    "ai_course/37_pca_1.md": (
        "9e275b323727956d9bbd6b78060bb541d33142db1e0de391a78a59d9b133bb8d",
        "1700e84592de396437d556b91cfb5521964ae126d02d22a5f07d75555b546a58",
    ),
    "ai_course/38_pca_2.md": (
        "16b767b38bf0f950a20bcf0265d23f41ac672f696ae8e9b1350ea4ca357a42df",
        "b12ca066d3973b9b0f714b998eaa54edf78dce884cb6dc934188f38d72610539",
    ),
    "ai_course/39_lda.md": (
        "4c72e7a6153aae236c375b4e74a844e780ead54eb528ec12e388f355076d54b8",
        "48379edf129ff2750db280ee7f86da4fc729ac9834fe3a46aa7b94a20a3db07d",
    ),
    "ai_course/40_probability_review.md": (
        "f2209e5b870636b2c06a3ed102a6a2d1dbf5a1f721924c8658974efe741f0d46",
        "5a5f111025c34b3de0d9b00ff4edb277445a47e31ddc81e5f17f175528f16ff8",
    ),
    "ai_course/41_mle_map.md": (
        "b676209bd9e218b25c5f456eeb1ea4896af10fca0f9aee3c7f8a73beb7561abf",
        "686bc75c561f3715367a0ec3b86aef0c0319082b749bd6af0f040c4b1cf4feed",
    ),
    "ai_course/42_naive_bayes.md": (
        "bc1b16cff375947f5c684b16daac4d7338826f5063178b9b33dbab3b02c9cc3a",
        "c02294d9be81cdf934492100d81a697c394953e0b862f1a710d2031c43975371",
    ),
    "ai_course/43_classification_metrics.md": (
        "77f4161734cec3150a1ce1bf2406789fd94307b7949700e1ab48c0e2367473a7",
        "9b2bdef8797f083ff5354dbc3f63b15d031ffce7a897efc2126ad72db53b8010",
    ),
    "ai_course/44_decision_trees.md": (
        "4b5a3f61db79401b618410fad146f56c243cad068b341f4e2cfc207aaf8bf8bb",
        "07863bcd81cdf61f3da2779ffd2120953f1a4046912b21b4147767cba12bbfa7",
    ),
    "ai_course/45_deep_learning_history.md": (
        "63b126174244fc64d85f077bd3bf6a58dc312c04ba1d2773054101f039df86d5",
        "7b8e2ffdd92f9972001e030b9ec552f66e2ac3a017105a7285064a4cfeaccaef",
    ),
    "ai_course/46_keras.md": (
        "1fb1ef5e97951e873e0b852ab64601dc4b7c20045b0f61d1f4a231aa02d5488f",
        "d600e9608ec0dae1594577e7d71c6ad64f9f6aa9976e360d0b35863409fbd0cb",
    ),
    "ai_course/47_convolution.md": (
        "c62687be2409d0b06c760ec8bda920ddbd0305b9aaa36a3f8a92e58f0a2f88a4",
        "4640e02f7f2929150e4385391d1e1b99b3d46edc6994b0e60b0831b3a1eda9ef",
    ),
    "network_admin_course/01_ip_subnet.md": (
        "29dca3961677d01954ecf7a8d76f9108babfa911258e0e2ab27e3f9f982eb027",
        "224b7a54c02466288522756e23f1c42512fd02c7a22e857e0a6769a55ceeb779",
    ),
    "network_admin_course/02_devices.md": (
        "462911be87e6f2ff25412696779d2c5e570f9141218b366bd6a3ceff9b802db8",
    ),
    "network_admin_course/03_routersim.md": (
        "ce59a397368d0964a92231223deb9ca0b389f4f4caf766a1d90c70076b4027d5",
    ),
    "network_admin_course/04_diagnostics.md": (
        "09e90e3d4e559bba40ec91f4dac4a748e619c86d9b447da8793f90833faf25f1",
    ),
    "network_admin_course/05_subnet_one_range.md": (
        "310f14d37a640352312a3d975f0337779714d24aa40e04634248b9e611d4a658",
    ),
    "network_admin_course/06_three_router_rip.md": (
        "ee8bcdb02a9316caf3574826ace5bf77806633bd1de150e78cb30f4138938d77",
        "f05e11d73d1a508181482805aa32b9934c15ba73cab0b8bfaccd9f8b6ac00db0",
    ),
    "network_admin_course/07_four_router_plan.md": (
        "bbbabe15d26ff8a5c493eafec29117a45b990b680caa4bb58bd3854695bc0061",
    ),
    "network_course/01_wireless_foundations.md": (
        "35f39cfd6eca6465afef14f8ab42eeb587989622cfe38a67d0ec5417e022063a",
    ),
    "network_course/02_wifi_standards.md": (
        "59e477b64e42fb9664ea8905c4f798fc4e71b33e74f33e914bf421534bb43c5b",
    ),
    "network_course/03_bluetooth.md": (
        "80fc0663473b6d69dfab4c0529660910e02f104da98163ccc608c6262864f15f",
    ),
    "network_course/04_radio_spectrum.md": (
        "7c0414b37f748596dc187e4a1c766c72b2a542a3f5549597c0f71463bd5280de",
    ),
    "network_course/05_access_points.md": (
        "ff65bd1b5fe5018d53123ccf7b98af96c5c9ef21976ae9f7bb2946d628397506",
    ),
    "network_course/06_satellite_access.md": (
        "5b7c9e2ef5ece84c442aa28aefea73022e2336b7164ecae102e18dc0c78d6968",
    ),
    "network_course/07_coverage_hidden_exposed.md": (
        "88b385b94cb933cd206f297ac80ecc7af9dcde53b7326b2c82ffba0d2e3f0b07",
    ),
    "network_course/08_csma_ca.md": (
        "82760a5f87b950e74d43bd4efbe960cf75465a414da7ceb64248e60f358b87be",
    ),
    "network_course/09_sensor_networks.md": (
        "edef2e79283b4d7f1c40ae27df8365e56a48230e00fd606c22c7d974f9db1036",
    ),
    "network_course/10_manet_basics.md": (
        "42b76e1670fb5f666f7fed3d8e54d173ecfebb9e31b54d9c8da6f9b8d181e763",
    ),
    "network_course/11_routing_algorithms.md": (
        "50d101f1faacc1d38a35c2135443f9886d8537a5d07826fff5d6a55c2064681b",
    ),
    "network_course/12_routing_families.md": (
        "5a3f38965c0953ddc5fc2219e0d88df37a962bde303c972459b9e7626a374b5d",
    ),
    "network_course/13_aodv.md": (
        "307a51ccc41ee7936d1a73d1642d9a1ae08f5a00696b3166d707b172c0460677",
    ),
    "network_course/14_olsr.md": (
        "b35f5314099342643f0515bc0ba3d73ef5357b2508da485d41e46be1aaa43143",
    ),
    "network_course/15_simulation.md": (
        "25cdc6ac62c4bbf4ec8ecce03df690e13c60bdfdcddc5ffd0b89f152a77de357",
    ),
}
