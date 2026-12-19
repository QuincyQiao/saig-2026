/* TensorFlow.js 4.22.0 core, converter, CPU and WebGL backends. Compiled for local use. Documentation addresses printed without URL schemes.
SSDLite MobileNet v2 COCO, storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/model.json. Converted large float weight tensors to unsigned 8-bit.

                                 Apache License
                           Version 2.0, January 2004
                        www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

Bundled license information:

@tensorflow/tfjs-core/dist/backends/backend.js:
@tensorflow/tfjs-core/dist/util_base.js:
@tensorflow/tfjs-core/dist/global_util.js:
@tensorflow/tfjs-core/dist/ops/complex.js:
@tensorflow/tfjs-core/dist/ops/clone.js:
@tensorflow/tfjs-core/dist/ops/add.js:
@tensorflow/tfjs-core/dist/ops/floorDiv.js:
@tensorflow/tfjs-core/dist/ops/div.js:
@tensorflow/tfjs-core/dist/ops/mul.js:
@tensorflow/tfjs-core/dist/ops/add_n.js:
@tensorflow/tfjs-core/dist/ops/all.js:
@tensorflow/tfjs-core/dist/ops/any.js:
@tensorflow/tfjs-core/dist/ops/atan2.js:
@tensorflow/tfjs-core/dist/ops/conv_util.js:
@tensorflow/tfjs-core/dist/ops/reshape.js:
@tensorflow/tfjs-core/dist/ops/avg_pool.js:
@tensorflow/tfjs-core/dist/ops/avg_pool_3d.js:
@tensorflow/tfjs-core/dist/ops/concat.js:
@tensorflow/tfjs-core/dist/ops/mat_mul.js:
@tensorflow/tfjs-core/dist/ops/basic_lstm_cell.js:
@tensorflow/tfjs-core/dist/ops/batch_to_space_nd.js:
@tensorflow/tfjs-core/dist/ops/batchnorm.js:
@tensorflow/tfjs-core/dist/ops/bincount.js:
@tensorflow/tfjs-core/dist/ops/broadcast_to.js:
@tensorflow/tfjs-core/dist/ops/fill.js:
@tensorflow/tfjs-core/dist/ops/conv2d.js:
@tensorflow/tfjs-core/dist/ops/conv2d_backprop_input.js:
@tensorflow/tfjs-core/dist/ops/conv3d.js:
@tensorflow/tfjs-core/dist/ops/conv3d_backprop_input.js:
@tensorflow/tfjs-core/dist/ops/dense_bincount.js:
@tensorflow/tfjs-core/dist/ops/depth_to_space.js:
@tensorflow/tfjs-core/dist/ops/depthwise_conv2d.js:
@tensorflow/tfjs-core/dist/ops/diag.js:
@tensorflow/tfjs-core/dist/ops/dilation2d.js:
@tensorflow/tfjs-core/dist/ops/equal.js:
@tensorflow/tfjs-core/dist/ops/where.js:
@tensorflow/tfjs-core/dist/ops/div_no_nan.js:
@tensorflow/tfjs-core/dist/ops/dot.js:
@tensorflow/tfjs-core/dist/ops/elu.js:
@tensorflow/tfjs-core/dist/ops/max.js:
@tensorflow/tfjs-core/dist/ops/pow.js:
@tensorflow/tfjs-core/dist/ops/expand_dims.js:
@tensorflow/tfjs-core/dist/ops/tile.js:
@tensorflow/tfjs-core/dist/ops/eye.js:
@tensorflow/tfjs-core/dist/ops/greater.js:
@tensorflow/tfjs-core/dist/ops/greater_equal.js:
@tensorflow/tfjs-core/dist/ops/imag.js:
@tensorflow/tfjs-core/dist/ops/leaky_relu.js:
@tensorflow/tfjs-core/dist/ops/less.js:
@tensorflow/tfjs-core/dist/ops/less_equal.js:
@tensorflow/tfjs-core/dist/ops/local_response_normalization.js:
@tensorflow/tfjs-core/dist/ops/sub.js:
@tensorflow/tfjs-core/dist/ops/log_sum_exp.js:
@tensorflow/tfjs-core/dist/ops/logical_and.js:
@tensorflow/tfjs-core/dist/ops/logical_not.js:
@tensorflow/tfjs-core/dist/ops/logical_or.js:
@tensorflow/tfjs-core/dist/ops/logical_xor.js:
@tensorflow/tfjs-core/dist/ops/max_pool.js:
@tensorflow/tfjs-core/dist/ops/max_pool_3d.js:
@tensorflow/tfjs-core/dist/ops/maximum.js:
@tensorflow/tfjs-core/dist/ops/minimum.js:
@tensorflow/tfjs-core/dist/ops/mirror_pad.js:
@tensorflow/tfjs-core/dist/ops/mod.js:
@tensorflow/tfjs-core/dist/ops/moments.js:
@tensorflow/tfjs-core/dist/ops/multinomial.js:
@tensorflow/tfjs-core/dist/ops/not_equal.js:
@tensorflow/tfjs-core/dist/ops/one_hot.js:
@tensorflow/tfjs-core/dist/ops/pad.js:
@tensorflow/tfjs-core/dist/ops/space_to_batch_nd.js:
@tensorflow/tfjs-core/dist/ops/prelu.js:
@tensorflow/tfjs-core/dist/ops/prod.js:
@tensorflow/tfjs-core/dist/ops/rand.js:
@tensorflow/tfjs-core/dist/ops/random_gamma.js:
@tensorflow/tfjs-core/dist/ops/random_normal.js:
@tensorflow/tfjs-core/dist/ops/random_uniform.js:
@tensorflow/tfjs-core/dist/ops/real.js:
@tensorflow/tfjs-core/dist/ops/relu.js:
@tensorflow/tfjs-core/dist/ops/relu6.js:
@tensorflow/tfjs-core/dist/ops/reverse_1d.js:
@tensorflow/tfjs-core/dist/ops/reverse_2d.js:
@tensorflow/tfjs-core/dist/ops/reverse_3d.js:
@tensorflow/tfjs-core/dist/ops/reverse_4d.js:
@tensorflow/tfjs-core/dist/ops/selu.js:
@tensorflow/tfjs-core/dist/ops/spectral/fft.js:
@tensorflow/tfjs-core/dist/ops/spectral/ifft.js:
@tensorflow/tfjs-core/dist/ops/split.js:
@tensorflow/tfjs-core/dist/ops/squared_difference.js:
@tensorflow/tfjs-core/dist/ops/squeeze.js:
@tensorflow/tfjs-core/dist/ops/stack.js:
@tensorflow/tfjs-core/dist/ops/truncated_normal.js:
@tensorflow/tfjs-core/dist/ops/unique.js:
@tensorflow/tfjs-core/dist/ops/unsorted_segment_sum.js:
@tensorflow/tfjs-core/dist/ops/unstack.js:
@tensorflow/tfjs-core/dist/ops/where_async.js:
@tensorflow/tfjs-core/dist/ops/conv2d_backprop_filter.js:
@tensorflow/tfjs-core/dist/ops/depthwise_conv2d_native_backprop_filter.js:
@tensorflow/tfjs-core/dist/ops/depthwise_conv2d_native_backprop_input.js:
@tensorflow/tfjs-core/dist/ops/image/crop_and_resize.js:
@tensorflow/tfjs-core/dist/ops/image/flip_left_right.js:
@tensorflow/tfjs-core/dist/ops/image/rotate_with_offset.js:
@tensorflow/tfjs-core/dist/ops/nonmax_util.js:
@tensorflow/tfjs-core/dist/ops/image/non_max_suppression.js:
@tensorflow/tfjs-core/dist/backends/non_max_suppression_impl.js:
@tensorflow/tfjs-core/dist/ops/image/non_max_suppression_async.js:
@tensorflow/tfjs-core/dist/ops/image/non_max_suppression_with_score.js:
@tensorflow/tfjs-core/dist/ops/image/non_max_suppression_with_score_async.js:
@tensorflow/tfjs-core/dist/ops/image/non_max_suppression_padded.js:
@tensorflow/tfjs-core/dist/ops/image/non_max_suppression_padded_async.js:
@tensorflow/tfjs-core/dist/ops/image/resize_bilinear.js:
@tensorflow/tfjs-core/dist/ops/image/resize_nearest_neighbor.js:
@tensorflow/tfjs-core/dist/ops/linalg/band_part.js:
@tensorflow/tfjs-core/dist/ops/linalg/gram_schmidt.js:
@tensorflow/tfjs-core/dist/ops/linalg/qr.js:
@tensorflow/tfjs-core/dist/ops/loss_ops_utils.js:
@tensorflow/tfjs-core/dist/ops/losses/absolute_difference.js:
@tensorflow/tfjs-core/dist/ops/losses/huber_loss.js:
@tensorflow/tfjs-core/dist/ops/losses/log_loss.js:
@tensorflow/tfjs-core/dist/ops/losses/mean_squared_error.js:
@tensorflow/tfjs-core/dist/ops/losses/sigmoid_cross_entropy.js:
@tensorflow/tfjs-core/dist/ops/losses/softmax_cross_entropy.js:
@tensorflow/tfjs-core/dist/ops/ops.js:
@tensorflow/tfjs-core/dist/ops/rotate_util.js:
@tensorflow/tfjs-core/dist/backends/kernel_impls.js:
@tensorflow/tfjs-backend-cpu/dist/utils/binary_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Complex.js:
@tensorflow/tfjs-backend-cpu/dist/utils/zeros_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Identity.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Real.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Cast.js:
@tensorflow/tfjs-backend-cpu/dist/utils/binary_utils.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Add.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Bincount_impl.js:
@tensorflow/tfjs-backend-cpu/dist/utils/unary_impl.js:
@tensorflow/tfjs-backend-cpu/dist/utils/unary_utils.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Concat_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Equal.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/FloorDiv.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/GatherV2_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Greater.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/GreaterEqual.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Less.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/LessEqual.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/LinSpace_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Max_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Maximum.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Minimum.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Multiply.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Neg.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/NotEqual.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Transpose_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Transpose.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Prod.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Range_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Scatter_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Slice.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SquaredDifference.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/StridedSlice_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Sub.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/TopK_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Unique_impl.js:
@tensorflow/tfjs-backend-cpu/dist/shared.js:
@tensorflow/tfjs-backend-cpu/dist/base.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/LeakyRelu.js:
@tensorflow/tfjs-backend-cpu/dist/utils/fused_utils.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Reshape.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/AddN.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/All.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Any.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ArgMax.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ArgMin.js:
@tensorflow/tfjs-backend-cpu/dist/utils/pool_utils.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/AvgPool.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/AvgPool3D.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/AvgPool3DGrad.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/AvgPoolGrad.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/BatchNorm.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/BatchToSpaceND.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Bincount.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Imag.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Concat.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Conv2D.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Conv2DBackpropFilter.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Conv2DBackpropInput.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Conv3D.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Conv3DBackpropFilterV2.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Conv3DBackpropInputV2.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Cos.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/CropAndResize.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Cumsum.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/DenseBincount.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/DepthToSpace.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/DepthwiseConv2dNative.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/DepthwiseConv2dNativeBackpropFilter.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/DepthwiseConv2dNativeBackpropInput.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Diag.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Dilation2D.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Dilation2DBackpropFilter.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Dilation2DBackpropInput.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Sum.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/EluGrad.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ExpandDims.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/RealDiv.js:
@tensorflow/tfjs-backend-cpu/dist/utils/fft_utils.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/FFT.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Fill.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/FlipLeftRight.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/FusedConv2D.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/FusedDepthwiseConv2D.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/GatherNd.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/GatherV2.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/IFFT.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/LinSpace.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/LogicalAnd.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/LogicalOr.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/LRN.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/LRNGrad.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Max.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/MaxPool.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/MaxPool3D.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/MaxPool3DGrad.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/MaxPoolGrad.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/MaxPoolWithArgmax_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/MaxPoolWithArgmax.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Mean.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Min.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/MirrorPad.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Mod.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Softmax.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Multinomial.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/NonMaxSuppressionV3.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/NonMaxSuppressionV4.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/OneHot.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ZerosLike.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/OnesLike.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Pack.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/PadV2.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Pow.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Range.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ResizeBilinear.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ResizeBilinearGrad.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ResizeNearestNeighbor.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ResizeNearestNeighborGrad.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Reverse.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/RotateWithOffset.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ScatterNd.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Select.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SpaceToBatchND.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SparseToDense.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SplitV.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/StridedSlice.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Tile.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/TopK.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Unpack.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/UnsortedSegmentSum.js:
@tensorflow/tfjs-backend-cpu/dist/register_all_kernels.js:
@tensorflow/tfjs-backend-cpu/dist/index.js:
@tensorflow/tfjs-backend-webgl/dist/kernel_utils/shared.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Identity.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Complex.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/LeakyRelu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Prelu.js:
@tensorflow/tfjs-backend-webgl/dist/kernel_utils/kernel_funcs_utils.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Multiply.js:
@tensorflow/tfjs-backend-webgl/dist/kernel_utils/reshape.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Reshape.js:
@tensorflow/tfjs-backend-webgl/dist/mean_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernel_utils/reduce.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Transpose_impl.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Sum_impl.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Sum.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Transpose.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/BatchMatMul_impl.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Abs.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Acos.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Acosh.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Add.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/AddN.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/All.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Any.js:
@tensorflow/tfjs-backend-webgl/dist/kernel_utils/arg_min_max.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ArgMax.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ArgMin.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Asin.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Asinh.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Atan.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Atan2.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Atanh.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/AvgPool.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/AvgPool3D.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/AvgPool3DGrad.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/AvgPoolGrad.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/BatchMatMul.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/BatchNorm.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Slice.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/BatchToSpaceND.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Bincount.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/NotEqual.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Real.js:
@tensorflow/tfjs-backend-webgl/dist/kernel_utils/int.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Cast.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Ceil.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ClipByValue.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ComplexAbs.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Imag.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Concat_impl.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Concat.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Conv2D_impl.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Conv2D.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Conv2DBackpropFilter.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Conv2DBackpropInput.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Conv3D.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Conv3DBackpropFilterV2.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Conv3DBackpropInputV2.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Cos.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Cosh.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/CropAndResize.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/DenseBincount.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/DepthToSpace.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/DepthwiseConv2dNative.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/DepthwiseConv2dNativeBackpropFilter.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/DepthwiseConv2dNativeBackpropInput.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Diag.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Dilation2D.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Elu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/EluGrad.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Equal.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Erf.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Exp.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Expm1.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/FFT_impl.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/FFT.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Fill.js:
@tensorflow/tfjs-backend-webgl/dist/flip_left_right_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/FlipLeftRight.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Floor.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/FloorDiv.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/FusedConv2D.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/FusedDepthwiseConv2D.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/GatherNd.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/GatherV2.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Greater.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/GreaterEqual.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/IFFT.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/IsFinite.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/IsInf.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/IsNaN.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Less.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/LessEqual.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/LinSpace.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Log.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Log1p.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/LogicalAnd.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/LogicalNot.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/LogicalOr.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/LRN.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/LRNGrad.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Max_impl.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Max.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Maximum.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/MaxPool.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/MaxPool3D.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/MaxPool3DGrad.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/MaxPoolGrad.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/MaxPoolWithArgmax_impl.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/MaxPoolWithArgmax.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Mean_impl.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Mean.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Min.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Minimum.js:
@tensorflow/tfjs-backend-webgl/dist/mirror_pad_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/mirror_pad_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/MirrorPad.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Mod.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/RealDiv.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Sub.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Softmax.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Multinomial.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Neg.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/NonMaxSuppressionV3.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/NonMaxSuppressionV4.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/NonMaxSuppressionV5.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/OneHot.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ZerosLike.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/OnesLike.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Pack.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/PadV2.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Pow.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Prod.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Range.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Reciprocal.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Relu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Relu6.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ResizeBilinear.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ResizeBilinearGrad.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ResizeNearestNeighbor.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ResizeNearestNeighborGrad.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Reverse.js:
@tensorflow/tfjs-backend-webgl/dist/rotate_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/RotateWithOffset.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Round.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Rsqrt.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ScatterNd.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Select.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Selu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Sigmoid.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Sign.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Sin.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Sinh.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Softplus.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/SpaceToBatchND.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/SparseToDense.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/SplitV.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Sqrt.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/SquaredDifference.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Step.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/StridedSlice.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Tan.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Tanh.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Tile.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/TopK.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Unpack.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/UnsortedSegmentSum.js:
@tensorflow/tfjs-backend-webgl/dist/register_all_kernels.js:
@tensorflow/tfjs-backend-webgl/dist/index.js:
@tensorflow/tfjs-core/dist/ops/ops_for_converter.js:
@tensorflow/tfjs-converter/dist/executor/tensor_utils.js:
@tensorflow/tfjs-converter/dist/executor/tensor_list.js:
@tensorflow/tfjs-converter/dist/executor/hash_table.js:
@tensorflow/tfjs-converter/dist/operations/executors/hash_table_executor.js:
  /**
   * @license
   * Copyright 2020 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-core/dist/environment.js:
@tensorflow/tfjs-core/dist/util.js:
@tensorflow/tfjs-core/dist/tape.js:
@tensorflow/tfjs-core/dist/tensor.js:
@tensorflow/tfjs-core/dist/types.js:
@tensorflow/tfjs-core/dist/device_util.js:
@tensorflow/tfjs-core/dist/ops/broadcast_util.js:
@tensorflow/tfjs-core/dist/ops/axis_util.js:
@tensorflow/tfjs-core/dist/browser_util.js:
@tensorflow/tfjs-core/dist/ops/concat_util.js:
@tensorflow/tfjs-core/dist/ops/reduce_util.js:
@tensorflow/tfjs-core/dist/index.js:
@tensorflow/tfjs-backend-webgl/dist/tex_util.js:
@tensorflow/tfjs-backend-webgl/dist/webgl_util.js:
@tensorflow/tfjs-backend-webgl/dist/shader_compiler.js:
@tensorflow/tfjs-backend-webgl/dist/gpgpu_math.js:
@tensorflow/tfjs-backend-webgl/dist/gpgpu_util.js:
@tensorflow/tfjs-backend-webgl/dist/gpgpu_context.js:
@tensorflow/tfjs-backend-webgl/dist/texture_manager.js:
@tensorflow/tfjs-backend-webgl/dist/unaryop_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/backend_webgl.js:
@tensorflow/tfjs-backend-webgl/dist/binaryop_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/reduce_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/transpose_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/argminmax_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/pool_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/avg_pool_backprop_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/batchnorm_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/slice_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/clip_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/concat_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/conv_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/conv_backprop_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/crop_and_resize_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/conv_gpu_depthwise.js:
@tensorflow/tfjs-backend-webgl/dist/dilation_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/gather_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/lrn_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/max_pool_backprop_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/multinomial_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/onehot_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/pad_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/resize_bilinear_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/reverse_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/select_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/strided_slice_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/tile_gpu.js:
  /**
   * @license
   * Copyright 2017 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-core/dist/log.js:
@tensorflow/tfjs-core/dist/profiler.js:
@tensorflow/tfjs-core/dist/tensor_format.js:
@tensorflow/tfjs-core/dist/tensor_util.js:
@tensorflow/tfjs-core/dist/engine.js:
@tensorflow/tfjs-core/dist/tensor_util_env.js:
@tensorflow/tfjs-core/dist/ops/operation.js:
@tensorflow/tfjs-core/dist/ops/tensor_ops_util.js:
@tensorflow/tfjs-core/dist/ops/tensor.js:
@tensorflow/tfjs-core/dist/io/types.js:
@tensorflow/tfjs-core/dist/globals.js:
@tensorflow/tfjs-core/dist/io/io_utils.js:
@tensorflow/tfjs-core/dist/io/router_registry.js:
@tensorflow/tfjs-core/dist/io/indexed_db.js:
@tensorflow/tfjs-core/dist/io/local_storage.js:
@tensorflow/tfjs-core/dist/io/model_management.js:
@tensorflow/tfjs-core/dist/ops/abs.js:
@tensorflow/tfjs-core/dist/ops/acos.js:
@tensorflow/tfjs-core/dist/ops/acosh.js:
@tensorflow/tfjs-core/dist/ops/asin.js:
@tensorflow/tfjs-core/dist/ops/asinh.js:
@tensorflow/tfjs-core/dist/ops/atan.js:
@tensorflow/tfjs-core/dist/ops/atanh.js:
@tensorflow/tfjs-core/dist/ops/sigmoid.js:
@tensorflow/tfjs-core/dist/ops/slice.js:
@tensorflow/tfjs-core/dist/ops/tanh.js:
@tensorflow/tfjs-core/dist/ops/ceil.js:
@tensorflow/tfjs-core/dist/ops/clip_by_value.js:
@tensorflow/tfjs-core/dist/ops/cos.js:
@tensorflow/tfjs-core/dist/ops/cosh.js:
@tensorflow/tfjs-core/dist/ops/cumsum.js:
@tensorflow/tfjs-core/dist/ops/zeros_like.js:
@tensorflow/tfjs-core/dist/ops/erf.js:
@tensorflow/tfjs-core/dist/ops/scalar.js:
@tensorflow/tfjs-core/dist/ops/sqrt.js:
@tensorflow/tfjs-core/dist/ops/sum.js:
@tensorflow/tfjs-core/dist/ops/norm.js:
@tensorflow/tfjs-core/dist/ops/exp.js:
@tensorflow/tfjs-core/dist/ops/expm1.js:
@tensorflow/tfjs-core/dist/ops/floor.js:
@tensorflow/tfjs-core/dist/ops/gather.js:
@tensorflow/tfjs-core/dist/ops/is_finite.js:
@tensorflow/tfjs-core/dist/ops/is_inf.js:
@tensorflow/tfjs-core/dist/ops/is_nan.js:
@tensorflow/tfjs-core/dist/ops/linspace.js:
@tensorflow/tfjs-core/dist/ops/log.js:
@tensorflow/tfjs-core/dist/ops/log1p.js:
@tensorflow/tfjs-core/dist/gradients.js:
@tensorflow/tfjs-core/dist/ops/neg.js:
@tensorflow/tfjs-core/dist/ops/softplus.js:
@tensorflow/tfjs-core/dist/ops/log_sigmoid.js:
@tensorflow/tfjs-core/dist/ops/max_pool_with_argmax.js:
@tensorflow/tfjs-core/dist/ops/zeros.js:
@tensorflow/tfjs-core/dist/ops/ones.js:
@tensorflow/tfjs-core/dist/ops/ones_like.js:
@tensorflow/tfjs-core/dist/ops/pool.js:
@tensorflow/tfjs-core/dist/ops/rand_util.js:
@tensorflow/tfjs-core/dist/ops/range.js:
@tensorflow/tfjs-core/dist/ops/reciprocal.js:
@tensorflow/tfjs-core/dist/ops/reverse.js:
@tensorflow/tfjs-core/dist/ops/round.js:
@tensorflow/tfjs-core/dist/ops/rsqrt.js:
@tensorflow/tfjs-core/dist/ops/sign.js:
@tensorflow/tfjs-core/dist/ops/sin.js:
@tensorflow/tfjs-core/dist/ops/sinh.js:
@tensorflow/tfjs-core/dist/ops/slice1d.js:
@tensorflow/tfjs-core/dist/ops/slice2d.js:
@tensorflow/tfjs-core/dist/ops/slice3d.js:
@tensorflow/tfjs-core/dist/ops/slice4d.js:
@tensorflow/tfjs-core/dist/ops/softmax.js:
@tensorflow/tfjs-core/dist/ops/spectral/irfft.js:
@tensorflow/tfjs-core/dist/ops/spectral/rfft.js:
@tensorflow/tfjs-core/dist/ops/step.js:
@tensorflow/tfjs-core/dist/ops/strided_slice.js:
@tensorflow/tfjs-core/dist/ops/tan.js:
@tensorflow/tfjs-core/dist/ops/tensor1d.js:
@tensorflow/tfjs-core/dist/ops/tensor2d.js:
@tensorflow/tfjs-core/dist/ops/tensor3d.js:
@tensorflow/tfjs-core/dist/ops/tensor4d.js:
@tensorflow/tfjs-core/dist/ops/tensor5d.js:
@tensorflow/tfjs-core/dist/ops/tensor6d.js:
@tensorflow/tfjs-core/dist/ops/topk.js:
@tensorflow/tfjs-core/dist/ops/variable.js:
@tensorflow/tfjs-core/dist/backends/where_impl.js:
@tensorflow/tfjs-core/dist/ops/boolean_mask.js:
@tensorflow/tfjs-core/dist/ops/transpose.js:
@tensorflow/tfjs-core/dist/ops/moving_average.js:
@tensorflow/tfjs-core/dist/ops/scatter_nd.js:
@tensorflow/tfjs-core/dist/ops/sparse_to_dense.js:
@tensorflow/tfjs-core/dist/ops/gather_nd.js:
@tensorflow/tfjs-core/dist/ops/dropout.js:
@tensorflow/tfjs-core/dist/serialization.js:
@tensorflow/tfjs-core/dist/optimizers/optimizer.js:
@tensorflow/tfjs-core/dist/optimizers/adadelta_optimizer.js:
@tensorflow/tfjs-core/dist/optimizers/adagrad_optimizer.js:
@tensorflow/tfjs-core/dist/optimizers/adam_optimizer.js:
@tensorflow/tfjs-core/dist/optimizers/adamax_optimizer.js:
@tensorflow/tfjs-core/dist/optimizers/sgd_optimizer.js:
@tensorflow/tfjs-core/dist/optimizers/momentum_optimizer.js:
@tensorflow/tfjs-core/dist/optimizers/rmsprop_optimizer.js:
@tensorflow/tfjs-core/dist/io/browser_files.js:
@tensorflow/tfjs-core/dist/io/weights_loader.js:
@tensorflow/tfjs-core/dist/io/http.js:
@tensorflow/tfjs-core/dist/io/passthrough.js:
@tensorflow/tfjs-core/dist/io/io.js:
@tensorflow/tfjs-core/dist/ops/array_ops_util.js:
@tensorflow/tfjs-core/dist/ops/selu_util.js:
@tensorflow/tfjs-core/dist/ops/erf_util.js:
@tensorflow/tfjs-core/dist/backends/complex_util.js:
@tensorflow/tfjs-core/dist/ops/segment_util.js:
@tensorflow/tfjs-core/dist/backends/backend_util.js:
@tensorflow/tfjs-backend-webgl/dist/canvas_util.js:
@tensorflow/tfjs-backend-webgl/dist/glsl_version.js:
@tensorflow/tfjs-backend-webgl/dist/shader_compiler_util.js:
@tensorflow/tfjs-backend-webgl/dist/encode_float_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/encode_float_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/encode_matrix_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/encode_matrix_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/packing_util.js:
@tensorflow/tfjs-backend-webgl/dist/pack_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/reshape_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/unaryop_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/unpack_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/binaryop_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/mulmat_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/binaryop_complex_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/batchnorm_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/clip_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/complex_abs_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/depth_to_space_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/conv_packed_gpu_depthwise.js:
@tensorflow/tfjs-backend-webgl/dist/conv_backprop_gpu_depthwise.js:
@tensorflow/tfjs-backend-webgl/dist/fft_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/FromPixels_utils/from_pixels_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/FromPixels_utils/from_pixels_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/lrn_grad_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/resize_bilinear_backprop_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/resize_nearest_neighbor_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/resize_nearest_neighbor_backprop_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/scatter_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/segment_gpu.js:
@tensorflow/tfjs-converter/dist/operations/executors/utils.js:
@tensorflow/tfjs-converter/dist/operations/operation_mapper.js:
@tensorflow/tfjs-converter/dist/operations/executors/arithmetic_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/basic_math_executor.js:
@tensorflow/tfjs-converter/dist/executor/tensor_array.js:
@tensorflow/tfjs-converter/dist/operations/executors/control_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/convolution_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/creation_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/dynamic_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/evaluation_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/graph_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/image_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/logical_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/matrices_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/normalization_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/reduction_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/slice_join_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/spectral_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/transformation_executor.js:
@tensorflow/tfjs-converter/dist/operations/operation_executor.js:
@tensorflow/tfjs-converter/dist/executor/graph_executor.js:
@tensorflow/tfjs-converter/dist/executor/graph_model.js:
@tensorflow/tfjs-converter/dist/index.js:
  /**
   * @license
   * Copyright 2018 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-core/dist/kernel_registry.js:
@tensorflow/tfjs-core/dist/flags.js:
@tensorflow/tfjs-core/dist/platforms/platform_browser.js:
@tensorflow/tfjs-core/dist/platforms/platform_node.js:
@tensorflow/tfjs-core/dist/ops/square.js:
@tensorflow/tfjs-core/dist/ops/dropout_util.js:
@tensorflow/tfjs-core/dist/ops/signal_ops_util.js:
@tensorflow/tfjs-core/dist/ops/in_top_k.js:
@tensorflow/tfjs-core/dist/ops/fused_util.js:
@tensorflow/tfjs-core/dist/ops/fused/conv2d.js:
@tensorflow/tfjs-core/dist/ops/fused/depthwise_conv2d.js:
@tensorflow/tfjs-core/dist/ops/fused/mat_mul.js:
@tensorflow/tfjs-core/dist/ops/fused_ops.js:
@tensorflow/tfjs-core/dist/ops/signal/hamming_window.js:
@tensorflow/tfjs-core/dist/ops/signal/hann_window.js:
@tensorflow/tfjs-core/dist/ops/signal/frame.js:
@tensorflow/tfjs-core/dist/ops/signal/stft.js:
@tensorflow/tfjs-core/dist/backends/non_max_suppression_util.js:
@tensorflow/tfjs-core/dist/io/progress.js:
@tensorflow/tfjs-backend-cpu/dist/cpu_util.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Tile_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/NonMaxSuppressionV5.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Square.js:
@tensorflow/tfjs-backend-webgl/dist/flags_webgl.js:
@tensorflow/tfjs-backend-webgl/dist/decode_matrix_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/decode_matrix_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/transpose_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/addn_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/addn_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/argminmax_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/slice_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/concat_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/im2col_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/diag_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/fill_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/FromPixels.js:
@tensorflow/tfjs-backend-webgl/dist/lrn_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/pad_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/resize_bilinear_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/resize_nearest_neighbor_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/reverse_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Square.js:
@tensorflow/tfjs-converter/dist/operations/custom_op/register.js:
@tensorflow/tfjs-converter/dist/operations/custom_op/node_value_impl.js:
@tensorflow/tfjs-converter/dist/executor/model_analysis.js:
  /**
   * @license
   * Copyright 2019 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-core/dist/platforms/is_typed_array_browser.js:
@tensorflow/tfjs-core/dist/ops/bitwise_and.js:
@tensorflow/tfjs-core/dist/ops/ensure_shape.js:
@tensorflow/tfjs-core/dist/ops/random_uniform_int.js:
@tensorflow/tfjs-core/dist/ops/image/rgb_to_grayscale.js:
@tensorflow/tfjs-core/dist/ops/string/static_regex_replace.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/BitwiseAnd.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/StaticRegexReplace.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Draw.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/BitwiseAnd.js:
@tensorflow/tfjs-backend-webgl/dist/conv_backprop_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/scatter_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/StaticRegexReplace.js:
  /**
   * @license
   * Copyright 2023 Google LLC.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-core/dist/hash_util.js:
@tensorflow/tfjs-core/dist/ops/broadcast_args.js:
@tensorflow/tfjs-core/dist/ops/einsum.js:
@tensorflow/tfjs-core/dist/ops/meshgrid.js:
@tensorflow/tfjs-core/dist/ops/image/grayscale_to_rgb.js:
@tensorflow/tfjs-core/dist/ops/image/transform.js:
@tensorflow/tfjs-core/dist/ops/sparse/sparse_fill_empty_rows.js:
@tensorflow/tfjs-core/dist/ops/sparse/sparse_reshape.js:
@tensorflow/tfjs-core/dist/ops/sparse/sparse_segment_mean.js:
@tensorflow/tfjs-core/dist/ops/sparse/sparse_segment_sum.js:
@tensorflow/tfjs-core/dist/ops/string/string_n_grams.js:
@tensorflow/tfjs-core/dist/ops/string/string_split.js:
@tensorflow/tfjs-core/dist/ops/string/string_to_hash_bucket_fast.js:
@tensorflow/tfjs-core/dist/ops/slice_util.js:
@tensorflow/tfjs-core/dist/backends/einsum_util.js:
@tensorflow/tfjs-core/dist/ops/sparse/sparse_fill_empty_rows_util.js:
@tensorflow/tfjs-core/dist/ops/sparse/sparse_reshape_util.js:
@tensorflow/tfjs-core/dist/ops/sparse/sparse_segment_reduction_util.js:
@tensorflow/tfjs-backend-cpu/dist/backend_cpu.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/GatherNd_Impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SparseFillEmptyRows_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SparseReshape_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SparseSegmentReduction_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/StringNGrams_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/StringSplit_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/StringToHashBucketFast_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/BroadcastArgs.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Einsum.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SparseFillEmptyRows.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SparseReshape.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SparseSegmentMean.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SparseSegmentSum.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/StringNGrams.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/StringSplit.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/StringToHashBucketFast.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Transform.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/BroadcastArgs.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Einsum.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/SparseFillEmptyRows.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/SparseReshape.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/SparseSegmentMean.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/SparseSegmentSum.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/StringNGrams.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/StringSplit.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/StringToHashBucketFast.js:
@tensorflow/tfjs-backend-webgl/dist/transform_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Transform.js:
@tensorflow/tfjs-converter/dist/flags.js:
@tensorflow/tfjs-converter/dist/operations/executors/sparse_executor.js:
@tensorflow/tfjs-converter/dist/operations/executors/string_executor.js:
  /**
   * @license
   * Copyright 2021 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-core/dist/ops/buffer.js:
@tensorflow/tfjs-core/dist/ops/cast.js:
@tensorflow/tfjs-core/dist/ops/print.js:
@tensorflow/tfjs-core/dist/base_side_effects.js:
@tensorflow/tfjs-core/dist/ops/arg_max.js:
@tensorflow/tfjs-core/dist/ops/arg_min.js:
@tensorflow/tfjs-core/dist/ops/min.js:
@tensorflow/tfjs-core/dist/ops/log_softmax.js:
@tensorflow/tfjs-core/dist/ops/mean.js:
@tensorflow/tfjs-core/dist/ops/setdiff1d_async.js:
@tensorflow/tfjs-core/dist/base.js:
@tensorflow/tfjs-backend-webgl/dist/base.js:
  /**
   * @license
   * Copyright 2020 Google Inc. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-core/dist/ops/cumprod.js:
  /**
   * @license
   * Copyright 2022 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the 'License');
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an 'AS IS' BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-core/dist/ops/euclidean_norm.js:
@tensorflow/tfjs-core/dist/ops/search_sorted.js:
@tensorflow/tfjs-core/dist/ops/lower_bound.js:
@tensorflow/tfjs-core/dist/ops/ragged_gather.js:
@tensorflow/tfjs-core/dist/ops/ragged_tensor_to_tensor.js:
@tensorflow/tfjs-core/dist/ops/random_standard_normal.js:
@tensorflow/tfjs-core/dist/ops/tensor_scatter_update.js:
@tensorflow/tfjs-core/dist/ops/upper_bound.js:
@tensorflow/tfjs-core/dist/ops/ragged_to_dense_util.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/RaggedGather_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/RaggedTensorToTensor_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Cumprod.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/RaggedGather.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/RaggedTensorToTensor.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SearchSorted_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/SearchSorted.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/TensorScatterUpdate.js:
@tensorflow/tfjs-backend-webgl/dist/conv_packed_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Cum_impl.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Cumprod.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Cumsum.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/RaggedGather.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/RaggedTensorToTensor.js:
@tensorflow/tfjs-backend-webgl/dist/search_sorted_gpu.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/SearchSorted.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/TensorScatterUpdate.js:
@tensorflow/tfjs-converter/dist/operations/executors/ragged_executor.js:
  /**
   * @license
   * Copyright 2022 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-core/dist/ops/ragged_range.js:
@tensorflow/tfjs-core/dist/optimizers/register_optimizers.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/RaggedRange_impl.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/RaggedRange.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/RaggedRange.js:
  /**
   * @license
   * Copyright 2022 Google LLC.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-core/dist/ops/image/threshold.js:
  /**
   * @license
   * Copyright 2021 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-backend-cpu/dist/kernels/Abs.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Ceil.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Exp.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Expm1.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Floor.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Log.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Rsqrt.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Sigmoid.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Sqrt.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Elu.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Prelu.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Relu.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Relu6.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/BatchMatMul.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/_FusedMatMul.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Acos.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Acosh.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Asin.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Asinh.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Atan.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Atan2.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Atanh.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ClipByValue.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/ComplexAbs.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Cosh.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Erf.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/IsFinite.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/IsInf.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/IsNaN.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Log1p.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/LogicalNot.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Reciprocal.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Round.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Selu.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Sign.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Sin.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Sinh.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Softplus.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Step.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Tan.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Tanh.js:
@tensorflow/tfjs-backend-cpu/dist/kernels/Unique.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/_FusedMatMul.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/ExpandDims.js:
@tensorflow/tfjs-backend-webgl/dist/kernels/Unique.js:
  /**
   * @license
   * Copyright 2020 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the License);
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an AS IS BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-converter/dist/data/compiled_api.js:
  /**
   * @license
   * Copyright 2019 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *
   * =============================================================================
   * /

@tensorflow/tfjs-converter/dist/operations/op_list/arithmetic.js:
@tensorflow/tfjs-converter/dist/operations/op_list/basic_math.js:
@tensorflow/tfjs-converter/dist/operations/op_list/control.js:
@tensorflow/tfjs-converter/dist/operations/op_list/convolution.js:
@tensorflow/tfjs-converter/dist/operations/op_list/creation.js:
@tensorflow/tfjs-converter/dist/operations/op_list/dynamic.js:
@tensorflow/tfjs-converter/dist/operations/op_list/evaluation.js:
@tensorflow/tfjs-converter/dist/operations/op_list/graph.js:
@tensorflow/tfjs-converter/dist/operations/op_list/hash_table.js:
@tensorflow/tfjs-converter/dist/operations/op_list/image.js:
@tensorflow/tfjs-converter/dist/operations/op_list/logical.js:
@tensorflow/tfjs-converter/dist/operations/op_list/matrices.js:
@tensorflow/tfjs-converter/dist/operations/op_list/normalization.js:
@tensorflow/tfjs-converter/dist/operations/op_list/reduction.js:
@tensorflow/tfjs-converter/dist/operations/op_list/slice_join.js:
@tensorflow/tfjs-converter/dist/operations/op_list/sparse.js:
@tensorflow/tfjs-converter/dist/operations/op_list/spectral.js:
@tensorflow/tfjs-converter/dist/operations/op_list/string.js:
@tensorflow/tfjs-converter/dist/operations/op_list/transformation.js:
  /**
   * @license
   * Copyright 2023 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   * /

@tensorflow/tfjs-converter/dist/version.js:
  /** @license See the LICENSE file. * /
 */
var r$=Object.create;var Cf=Object.defineProperty;var o$=Object.getOwnPropertyDescriptor;var n$=Object.getOwnPropertyNames;var s$=Object.getPrototypeOf,a$=Object.prototype.hasOwnProperty;var or=(r,t)=>()=>{try{return t||r((t={exports:{}}).exports,t),t.exports}catch(e){throw t=0,e}},_t=(r,t)=>{for(var e in t)Cf(r,e,{get:t[e],enumerable:!0})},i$=(r,t,e,o)=>{if(t&&typeof t=="object"||typeof t=="function")for(let n of n$(t))!a$.call(r,n)&&n!==e&&Cf(r,n,{get:()=>t[n],enumerable:!(o=o$(t,n))||o.enumerable});return r};var Sf=(r,t,e)=>(e=r!=null?r$(s$(r)):{},i$(t||!r||!r.__esModule?Cf(e,"default",{value:r,enumerable:!0}):e,r));var Yg=or((BU,Xg)=>{Xg.exports=Gt;var nr=null;try{nr=new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0,97,115,109,1,0,0,0,1,13,2,96,0,1,127,96,4,127,127,127,127,1,127,3,7,6,0,1,1,1,1,1,6,6,1,127,1,65,0,11,7,50,6,3,109,117,108,0,1,5,100,105,118,95,115,0,2,5,100,105,118,95,117,0,3,5,114,101,109,95,115,0,4,5,114,101,109,95,117,0,5,8,103,101,116,95,104,105,103,104,0,0,10,191,1,6,4,0,35,0,11,36,1,1,126,32,0,173,32,1,173,66,32,134,132,32,2,173,32,3,173,66,32,134,132,126,34,4,66,32,135,167,36,0,32,4,167,11,36,1,1,126,32,0,173,32,1,173,66,32,134,132,32,2,173,32,3,173,66,32,134,132,127,34,4,66,32,135,167,36,0,32,4,167,11,36,1,1,126,32,0,173,32,1,173,66,32,134,132,32,2,173,32,3,173,66,32,134,132,128,34,4,66,32,135,167,36,0,32,4,167,11,36,1,1,126,32,0,173,32,1,173,66,32,134,132,32,2,173,32,3,173,66,32,134,132,129,34,4,66,32,135,167,36,0,32,4,167,11,36,1,1,126,32,0,173,32,1,173,66,32,134,132,32,2,173,32,3,173,66,32,134,132,130,34,4,66,32,135,167,36,0,32,4,167,11])),{}).exports}catch{}function Gt(r,t,e){this.low=r|0,this.high=t|0,this.unsigned=!!e}Gt.prototype.__isLong__;Object.defineProperty(Gt.prototype,"__isLong__",{value:!0});function Ue(r){return(r&&r.__isLong__)===!0}Gt.isLong=Ue;var Mg={},zg={};function Un(r,t){var e,o,n;return t?(r>>>=0,(n=0<=r&&r<256)&&(o=zg[r],o)?o:(e=Ut(r,(r|0)<0?-1:0,!0),n&&(zg[r]=e),e)):(r|=0,(n=-128<=r&&r<128)&&(o=Mg[r],o)?o:(e=Ut(r,r<0?-1:0,!1),n&&(Mg[r]=e),e))}Gt.fromInt=Un;function sr(r,t){if(isNaN(r))return t?Gn:ar;if(t){if(r<0)return Gn;if(r>=Hg)return jg}else{if(r<=-Gg)return Ge;if(r+1>=Gg)return qg}return r<0?sr(-r,t).neg():Ut(r%ui|0,r/ui|0,t)}Gt.fromNumber=sr;function Ut(r,t,e){return new Gt(r,t,e)}Gt.fromBits=Ut;var Sl=Math.pow;function Lf(r,t,e){if(r.length===0)throw Error("empty string");if(r==="NaN"||r==="Infinity"||r==="+Infinity"||r==="-Infinity")return ar;if(typeof t=="number"?(e=t,t=!1):t=!!t,e=e||10,e<2||36<e)throw RangeError("radix");var o;if((o=r.indexOf("-"))>0)throw Error("interior hyphen");if(o===0)return Lf(r.substring(1),t,e).neg();for(var n=sr(Sl(e,8)),s=ar,a=0;a<r.length;a+=8){var i=Math.min(8,r.length-a),c=parseInt(r.substring(a,a+i),e);if(i<8){var l=sr(Sl(e,i));s=s.mul(l).add(sr(c))}else s=s.mul(n),s=s.add(sr(c))}return s.unsigned=t,s}Gt.fromString=Lf;function xr(r,t){return typeof r=="number"?sr(r,t):typeof r=="string"?Lf(r,t):Ut(r.low,r.high,typeof t=="boolean"?t:r.unsigned)}Gt.fromValue=xr;var Wg=65536,A$=1<<24,ui=Wg*Wg,Hg=ui*ui,Gg=Hg/2,Ug=Un(A$),ar=Un(0);Gt.ZERO=ar;var Gn=Un(0,!0);Gt.UZERO=Gn;var li=Un(1);Gt.ONE=li;var Kg=Un(1,!0);Gt.UONE=Kg;var Pf=Un(-1);Gt.NEG_ONE=Pf;var qg=Ut(-1,2147483647,!1);Gt.MAX_VALUE=qg;var jg=Ut(-1,-1,!0);Gt.MAX_UNSIGNED_VALUE=jg;var Ge=Ut(0,-2147483648,!1);Gt.MIN_VALUE=Ge;var J=Gt.prototype;J.toInt=function(){return this.unsigned?this.low>>>0:this.low};J.toNumber=function(){return this.unsigned?(this.high>>>0)*ui+(this.low>>>0):this.high*ui+(this.low>>>0)};J.toString=function(t){if(t=t||10,t<2||36<t)throw RangeError("radix");if(this.isZero())return"0";if(this.isNegative())if(this.eq(Ge)){var e=sr(t),o=this.div(e),n=o.mul(e).sub(this);return o.toString(t)+n.toInt().toString(t)}else return"-"+this.neg().toString(t);for(var s=sr(Sl(t,6),this.unsigned),a=this,i="";;){var c=a.div(s),l=a.sub(c.mul(s)).toInt()>>>0,u=l.toString(t);if(a=c,a.isZero())return u+i;for(;u.length<6;)u="0"+u;i=""+u+i}};J.getHighBits=function(){return this.high};J.getHighBitsUnsigned=function(){return this.high>>>0};J.getLowBits=function(){return this.low};J.getLowBitsUnsigned=function(){return this.low>>>0};J.getNumBitsAbs=function(){if(this.isNegative())return this.eq(Ge)?64:this.neg().getNumBitsAbs();for(var t=this.high!=0?this.high:this.low,e=31;e>0&&(t&1<<e)==0;e--);return this.high!=0?e+33:e+1};J.isZero=function(){return this.high===0&&this.low===0};J.eqz=J.isZero;J.isNegative=function(){return!this.unsigned&&this.high<0};J.isPositive=function(){return this.unsigned||this.high>=0};J.isOdd=function(){return(this.low&1)===1};J.isEven=function(){return(this.low&1)===0};J.equals=function(t){return Ue(t)||(t=xr(t)),this.unsigned!==t.unsigned&&this.high>>>31===1&&t.high>>>31===1?!1:this.high===t.high&&this.low===t.low};J.eq=J.equals;J.notEquals=function(t){return!this.eq(t)};J.neq=J.notEquals;J.ne=J.notEquals;J.lessThan=function(t){return this.comp(t)<0};J.lt=J.lessThan;J.lessThanOrEqual=function(t){return this.comp(t)<=0};J.lte=J.lessThanOrEqual;J.le=J.lessThanOrEqual;J.greaterThan=function(t){return this.comp(t)>0};J.gt=J.greaterThan;J.greaterThanOrEqual=function(t){return this.comp(t)>=0};J.gte=J.greaterThanOrEqual;J.ge=J.greaterThanOrEqual;J.compare=function(t){if(Ue(t)||(t=xr(t)),this.eq(t))return 0;var e=this.isNegative(),o=t.isNegative();return e&&!o?-1:!e&&o?1:this.unsigned?t.high>>>0>this.high>>>0||t.high===this.high&&t.low>>>0>this.low>>>0?-1:1:this.sub(t).isNegative()?-1:1};J.comp=J.compare;J.negate=function(){return!this.unsigned&&this.eq(Ge)?Ge:this.not().add(li)};J.neg=J.negate;J.add=function(t){Ue(t)||(t=xr(t));var e=this.high>>>16,o=this.high&65535,n=this.low>>>16,s=this.low&65535,a=t.high>>>16,i=t.high&65535,c=t.low>>>16,l=t.low&65535,u=0,p=0,m=0,f=0;return f+=s+l,m+=f>>>16,f&=65535,m+=n+c,p+=m>>>16,m&=65535,p+=o+i,u+=p>>>16,p&=65535,u+=e+a,u&=65535,Ut(m<<16|f,u<<16|p,this.unsigned)};J.subtract=function(t){return Ue(t)||(t=xr(t)),this.add(t.neg())};J.sub=J.subtract;J.multiply=function(t){if(this.isZero())return ar;if(Ue(t)||(t=xr(t)),nr){var e=nr.mul(this.low,this.high,t.low,t.high);return Ut(e,nr.get_high(),this.unsigned)}if(t.isZero())return ar;if(this.eq(Ge))return t.isOdd()?Ge:ar;if(t.eq(Ge))return this.isOdd()?Ge:ar;if(this.isNegative())return t.isNegative()?this.neg().mul(t.neg()):this.neg().mul(t).neg();if(t.isNegative())return this.mul(t.neg()).neg();if(this.lt(Ug)&&t.lt(Ug))return sr(this.toNumber()*t.toNumber(),this.unsigned);var o=this.high>>>16,n=this.high&65535,s=this.low>>>16,a=this.low&65535,i=t.high>>>16,c=t.high&65535,l=t.low>>>16,u=t.low&65535,p=0,m=0,f=0,d=0;return d+=a*u,f+=d>>>16,d&=65535,f+=s*u,m+=f>>>16,f&=65535,f+=a*l,m+=f>>>16,f&=65535,m+=n*u,p+=m>>>16,m&=65535,m+=s*l,p+=m>>>16,m&=65535,m+=a*c,p+=m>>>16,m&=65535,p+=o*u+n*l+s*c+a*i,p&=65535,Ut(f<<16|d,p<<16|m,this.unsigned)};J.mul=J.multiply;J.divide=function(t){if(Ue(t)||(t=xr(t)),t.isZero())throw Error("division by zero");if(nr){if(!this.unsigned&&this.high===-2147483648&&t.low===-1&&t.high===-1)return this;var e=(this.unsigned?nr.div_u:nr.div_s)(this.low,this.high,t.low,t.high);return Ut(e,nr.get_high(),this.unsigned)}if(this.isZero())return this.unsigned?Gn:ar;var o,n,s;if(this.unsigned){if(t.unsigned||(t=t.toUnsigned()),t.gt(this))return Gn;if(t.gt(this.shru(1)))return Kg;s=Gn}else{if(this.eq(Ge)){if(t.eq(li)||t.eq(Pf))return Ge;if(t.eq(Ge))return li;var a=this.shr(1);return o=a.div(t).shl(1),o.eq(ar)?t.isNegative()?li:Pf:(n=this.sub(t.mul(o)),s=o.add(n.div(t)),s)}else if(t.eq(Ge))return this.unsigned?Gn:ar;if(this.isNegative())return t.isNegative()?this.neg().div(t.neg()):this.neg().div(t).neg();if(t.isNegative())return this.div(t.neg()).neg();s=ar}for(n=this;n.gte(t);){o=Math.max(1,Math.floor(n.toNumber()/t.toNumber()));for(var i=Math.ceil(Math.log(o)/Math.LN2),c=i<=48?1:Sl(2,i-48),l=sr(o),u=l.mul(t);u.isNegative()||u.gt(n);)o-=c,l=sr(o,this.unsigned),u=l.mul(t);l.isZero()&&(l=li),s=s.add(l),n=n.sub(u)}return s};J.div=J.divide;J.modulo=function(t){if(Ue(t)||(t=xr(t)),nr){var e=(this.unsigned?nr.rem_u:nr.rem_s)(this.low,this.high,t.low,t.high);return Ut(e,nr.get_high(),this.unsigned)}return this.sub(this.div(t).mul(t))};J.mod=J.modulo;J.rem=J.modulo;J.not=function(){return Ut(~this.low,~this.high,this.unsigned)};J.and=function(t){return Ue(t)||(t=xr(t)),Ut(this.low&t.low,this.high&t.high,this.unsigned)};J.or=function(t){return Ue(t)||(t=xr(t)),Ut(this.low|t.low,this.high|t.high,this.unsigned)};J.xor=function(t){return Ue(t)||(t=xr(t)),Ut(this.low^t.low,this.high^t.high,this.unsigned)};J.shiftLeft=function(t){return Ue(t)&&(t=t.toInt()),(t&=63)===0?this:t<32?Ut(this.low<<t,this.high<<t|this.low>>>32-t,this.unsigned):Ut(0,this.low<<t-32,this.unsigned)};J.shl=J.shiftLeft;J.shiftRight=function(t){return Ue(t)&&(t=t.toInt()),(t&=63)===0?this:t<32?Ut(this.low>>>t|this.high<<32-t,this.high>>t,this.unsigned):Ut(this.high>>t-32,this.high>=0?0:-1,this.unsigned)};J.shr=J.shiftRight;J.shiftRightUnsigned=function(t){if(Ue(t)&&(t=t.toInt()),t&=63,t===0)return this;var e=this.high;if(t<32){var o=this.low;return Ut(o>>>t|e<<32-t,e>>>t,this.unsigned)}else return t===32?Ut(e,0,this.unsigned):Ut(e>>>t-32,0,this.unsigned)};J.shru=J.shiftRightUnsigned;J.shr_u=J.shiftRightUnsigned;J.toSigned=function(){return this.unsigned?Ut(this.low,this.high,!1):this};J.toUnsigned=function(){return this.unsigned?this:Ut(this.low,this.high,!0)};J.toBytes=function(t){return t?this.toBytesLE():this.toBytesBE()};J.toBytesLE=function(){var t=this.high,e=this.low;return[e&255,e>>>8&255,e>>>16&255,e>>>24,t&255,t>>>8&255,t>>>16&255,t>>>24]};J.toBytesBE=function(){var t=this.high,e=this.low;return[t>>>24,t>>>16&255,t>>>8&255,t&255,e>>>24,e>>>16&255,e>>>8&255,e&255]};Gt.fromBytes=function(t,e,o){return o?Gt.fromBytesLE(t,e):Gt.fromBytesBE(t,e)};Gt.fromBytesLE=function(t,e){return new Gt(t[0]|t[1]<<8|t[2]<<16|t[3]<<24,t[4]|t[5]<<8|t[6]<<16|t[7]<<24,e)};Gt.fromBytesBE=function(t,e){return new Gt(t[4]<<24|t[5]<<16|t[6]<<8|t[7],t[0]<<24|t[1]<<16|t[2]<<8|t[3],e)}});var Ox=or(()=>{});var Px=or(()=>{});var pb=or((ub,fd)=>{(function(r,t,e){function o(i){var c=this,l=a();c.next=function(){var u=2091639*c.s0+c.c*23283064365386963e-26;return c.s0=c.s1,c.s1=c.s2,c.s2=u-(c.c=u|0)},c.c=1,c.s0=l(" "),c.s1=l(" "),c.s2=l(" "),c.s0-=l(i),c.s0<0&&(c.s0+=1),c.s1-=l(i),c.s1<0&&(c.s1+=1),c.s2-=l(i),c.s2<0&&(c.s2+=1),l=null}function n(i,c){return c.c=i.c,c.s0=i.s0,c.s1=i.s1,c.s2=i.s2,c}function s(i,c){var l=new o(i),u=c&&c.state,p=l.next;return p.int32=function(){return l.next()*4294967296|0},p.double=function(){return p()+(p()*2097152|0)*11102230246251565e-32},p.quick=p,u&&(typeof u=="object"&&n(u,l),p.state=function(){return n(l,{})}),p}function a(){var i=4022871197,c=function(l){l=String(l);for(var u=0;u<l.length;u++){i+=l.charCodeAt(u);var p=.02519603282416938*i;i=p>>>0,p-=i,p*=i,i=p>>>0,p-=i,i+=p*4294967296}return(i>>>0)*23283064365386963e-26};return c}t&&t.exports?t.exports=s:e&&e.amd?e(function(){return s}):this.alea=s})(ub,typeof fd=="object"&&fd,typeof define=="function"&&define)});var fb=or((mb,dd)=>{(function(r,t,e){function o(a){var i=this,c="";i.x=0,i.y=0,i.z=0,i.w=0,i.next=function(){var u=i.x^i.x<<11;return i.x=i.y,i.y=i.z,i.z=i.w,i.w^=i.w>>>19^u^u>>>8},a===(a|0)?i.x=a:c+=a;for(var l=0;l<c.length+64;l++)i.x^=c.charCodeAt(l)|0,i.next()}function n(a,i){return i.x=a.x,i.y=a.y,i.z=a.z,i.w=a.w,i}function s(a,i){var c=new o(a),l=i&&i.state,u=function(){return(c.next()>>>0)/4294967296};return u.double=function(){do var p=c.next()>>>11,m=(c.next()>>>0)/4294967296,f=(p+m)/(1<<21);while(f===0);return f},u.int32=c.next,u.quick=u,l&&(typeof l=="object"&&n(l,c),u.state=function(){return n(c,{})}),u}t&&t.exports?t.exports=s:e&&e.amd?e(function(){return s}):this.xor128=s})(mb,typeof dd=="object"&&dd,typeof define=="function"&&define)});var hb=or((db,hd)=>{(function(r,t,e){function o(a){var i=this,c="";i.next=function(){var u=i.x^i.x>>>2;return i.x=i.y,i.y=i.z,i.z=i.w,i.w=i.v,(i.d=i.d+362437|0)+(i.v=i.v^i.v<<4^(u^u<<1))|0},i.x=0,i.y=0,i.z=0,i.w=0,i.v=0,a===(a|0)?i.x=a:c+=a;for(var l=0;l<c.length+64;l++)i.x^=c.charCodeAt(l)|0,l==c.length&&(i.d=i.x<<10^i.x>>>4),i.next()}function n(a,i){return i.x=a.x,i.y=a.y,i.z=a.z,i.w=a.w,i.v=a.v,i.d=a.d,i}function s(a,i){var c=new o(a),l=i&&i.state,u=function(){return(c.next()>>>0)/4294967296};return u.double=function(){do var p=c.next()>>>11,m=(c.next()>>>0)/4294967296,f=(p+m)/(1<<21);while(f===0);return f},u.int32=c.next,u.quick=u,l&&(typeof l=="object"&&n(l,c),u.state=function(){return n(c,{})}),u}t&&t.exports?t.exports=s:e&&e.amd?e(function(){return s}):this.xorwow=s})(db,typeof hd=="object"&&hd,typeof define=="function"&&define)});var xb=or((gb,gd)=>{(function(r,t,e){function o(a){var i=this;i.next=function(){var l=i.x,u=i.i,p,m,f;return p=l[u],p^=p>>>7,m=p^p<<24,p=l[u+1&7],m^=p^p>>>10,p=l[u+3&7],m^=p^p>>>3,p=l[u+4&7],m^=p^p<<7,p=l[u+7&7],p=p^p<<13,m^=p^p<<9,l[u]=m,i.i=u+1&7,m};function c(l,u){var p,m,f=[];if(u===(u|0))m=f[0]=u;else for(u=""+u,p=0;p<u.length;++p)f[p&7]=f[p&7]<<15^u.charCodeAt(p)+f[p+1&7]<<13;for(;f.length<8;)f.push(0);for(p=0;p<8&&f[p]===0;++p);for(p==8?m=f[7]=-1:m=f[p],l.x=f,l.i=0,p=256;p>0;--p)l.next()}c(i,a)}function n(a,i){return i.x=a.x.slice(),i.i=a.i,i}function s(a,i){a==null&&(a=+new Date);var c=new o(a),l=i&&i.state,u=function(){return(c.next()>>>0)/4294967296};return u.double=function(){do var p=c.next()>>>11,m=(c.next()>>>0)/4294967296,f=(p+m)/(1<<21);while(f===0);return f},u.int32=c.next,u.quick=u,l&&(l.x&&n(l,c),u.state=function(){return n(c,{})}),u}t&&t.exports?t.exports=s:e&&e.amd?e(function(){return s}):this.xorshift7=s})(gb,typeof gd=="object"&&gd,typeof define=="function"&&define)});var bb=or((yb,xd)=>{(function(r,t,e){function o(a){var i=this;i.next=function(){var l=i.w,u=i.X,p=i.i,m,f;return i.w=l=l+1640531527|0,f=u[p+34&127],m=u[p=p+1&127],f^=f<<13,m^=m<<17,f^=f>>>15,m^=m>>>12,f=u[p]=f^m,i.i=p,f+(l^l>>>16)|0};function c(l,u){var p,m,f,d,g,h=[],x=128;for(u===(u|0)?(m=u,u=null):(u=u+"\0",m=0,x=Math.max(x,u.length)),f=0,d=-32;d<x;++d)u&&(m^=u.charCodeAt((d+32)%u.length)),d===0&&(g=m),m^=m<<10,m^=m>>>15,m^=m<<4,m^=m>>>13,d>=0&&(g=g+1640531527|0,p=h[d&127]^=m+g,f=p==0?f+1:0);for(f>=128&&(h[(u&&u.length||0)&127]=-1),f=127,d=512;d>0;--d)m=h[f+34&127],p=h[f=f+1&127],m^=m<<13,p^=p<<17,m^=m>>>15,p^=p>>>12,h[f]=m^p;l.w=g,l.X=h,l.i=f}c(i,a)}function n(a,i){return i.i=a.i,i.w=a.w,i.X=a.X.slice(),i}function s(a,i){a==null&&(a=+new Date);var c=new o(a),l=i&&i.state,u=function(){return(c.next()>>>0)/4294967296};return u.double=function(){do var p=c.next()>>>11,m=(c.next()>>>0)/4294967296,f=(p+m)/(1<<21);while(f===0);return f},u.int32=c.next,u.quick=u,l&&(l.X&&n(l,c),u.state=function(){return n(c,{})}),u}t&&t.exports?t.exports=s:e&&e.amd?e(function(){return s}):this.xor4096=s})(yb,typeof xd=="object"&&xd,typeof define=="function"&&define)});var Sb=or((Cb,yd)=>{(function(r,t,e){function o(a){var i=this,c="";i.next=function(){var u=i.b,p=i.c,m=i.d,f=i.a;return u=u<<25^u>>>7^p,p=p-m|0,m=m<<24^m>>>8^f,f=f-u|0,i.b=u=u<<20^u>>>12^p,i.c=p=p-m|0,i.d=m<<16^p>>>16^f,i.a=f-u|0},i.a=0,i.b=0,i.c=-1640531527,i.d=1367130551,a===Math.floor(a)?(i.a=a/4294967296|0,i.b=a|0):c+=a;for(var l=0;l<c.length+20;l++)i.b^=c.charCodeAt(l)|0,i.next()}function n(a,i){return i.a=a.a,i.b=a.b,i.c=a.c,i.d=a.d,i}function s(a,i){var c=new o(a),l=i&&i.state,u=function(){return(c.next()>>>0)/4294967296};return u.double=function(){do var p=c.next()>>>11,m=(c.next()>>>0)/4294967296,f=(p+m)/(1<<21);while(f===0);return f},u.int32=c.next,u.quick=u,l&&(typeof l=="object"&&n(l,c),u.state=function(){return n(c,{})}),u}t&&t.exports?t.exports=s:e&&e.amd?e(function(){return s}):this.tychei=s})(Cb,typeof yd=="object"&&yd,typeof define=="function"&&define)});var wb=or(()=>{});var Tb=or((Nb,du)=>{(function(r,t,e){var o=256,n=6,s=52,a="random",i=e.pow(o,n),c=e.pow(2,s),l=c*2,u=o-1,p;function m(N,w,E){var $=[];w=w==!0?{entropy:!0}:w||{};var R=h(g(w.entropy?[N,b(t)]:N??x(),3),$),A=new f($),_=function(){for(var F=A.g(n),O=i,L=0;F<c;)F=(F+L)*o,O*=o,L=A.g(1);for(;F>=l;)F/=2,O/=2,L>>>=1;return(F+L)/O};return _.int32=function(){return A.g(4)|0},_.quick=function(){return A.g(4)/4294967296},_.double=_,h(b(A.S),t),(w.pass||E||function(F,O,L,B){return B&&(B.S&&d(B,A),F.state=function(){return d(A,{})}),L?(e[a]=F,O):F})(_,R,"global"in w?w.global:this==e,w.state)}function f(N){var w,E=N.length,$=this,R=0,A=$.i=$.j=0,_=$.S=[];for(E||(N=[E++]);R<o;)_[R]=R++;for(R=0;R<o;R++)_[R]=_[A=u&A+N[R%E]+(w=_[R])],_[A]=w;($.g=function(F){for(var O,L=0,B=$.i,M=$.j,V=$.S;F--;)O=V[B=u&B+1],L=L*o+V[u&(V[B]=V[M=u&M+O])+(V[M]=O)];return $.i=B,$.j=M,L})(o)}function d(N,w){return w.i=N.i,w.j=N.j,w.S=N.S.slice(),w}function g(N,w){var E=[],$=typeof N,R;if(w&&$=="object")for(R in N)try{E.push(g(N[R],w-1))}catch{}return E.length?E:$=="string"?N:N+"\0"}function h(N,w){for(var E=N+"",$,R=0;R<E.length;)w[u&R]=u&($^=w[u&R]*19)+E.charCodeAt(R++);return b(w)}function x(){try{var N;return p&&(N=p.randomBytes)?N=N(o):(N=new Uint8Array(o),(r.crypto||r.msCrypto).getRandomValues(N)),b(N)}catch{var w=r.navigator,E=w&&w.plugins;return[+new Date,r,E,r.screen,b(t)]}}function b(N){return String.fromCharCode.apply(0,N)}if(h(e.random(),t),typeof du=="object"&&du.exports){du.exports=m;try{p=wb()}catch{}}else typeof define=="function"&&define.amd?define(function(){return m}):e["seed"+a]=m})(typeof self<"u"?self:Nb,[],Math)});var bd=or((set,Ib)=>{var nD=pb(),sD=fb(),aD=hb(),iD=xb(),cD=bb(),lD=Sb(),ss=Tb();ss.alea=nD;ss.xor128=sD;ss.xorwow=aD;ss.xorshift7=iD;ss.xor4096=cD;ss.tychei=lD;Ib.exports=ss});var Go=class{constructor(t,e){this.backend=t,this.dataMover=e,this.data=new WeakMap,this.dataIdsCount=0}get(t){return this.data.has(t)||this.dataMover.moveData(this.backend,t),this.data.get(t)}set(t,e){this.dataIdsCount++,this.data.set(t,e)}has(t){return this.data.has(t)}delete(t){return this.dataIdsCount--,this.data.delete(t)}numDataIds(){return this.dataIdsCount}},qr=class{refCount(t){return ze("refCount")}incRef(t){return ze("incRef")}timerAvailable(){return!0}time(t){return ze("time")}read(t){return ze("read")}readSync(t){return ze("readSync")}readToGPU(t,e){return ze("readToGPU")}numDataIds(){return ze("numDataIds")}disposeData(t,e){return ze("disposeData")}write(t,e,o){return ze("write")}move(t,e,o,n,s){return ze("move")}createTensorFromGPUData(t,e,o){return ze("createTensorFromGPUData")}memory(){return ze("memory")}floatPrecision(){return ze("floatPrecision")}epsilon(){return this.floatPrecision()===32?1e-7:1e-4}dispose(){return ze("dispose")}};function ze(r){throw new Error(`'${r}' not yet implemented or not found in the registry. This kernel may not be supported by the tfjs backend you have chosen`)}function Rg(r){let t=r.length,e=0;for(;t>0;)e=Math.random()*t|0,t--,al(r,t,e)}function c$(r,t){if(r.length!==t.length)throw new Error(`Array sizes must match to be shuffled together First array length was ${r.length}Second array length was ${t.length}`);let e=r.length,o=0;for(;e>0;)o=Math.random()*e|0,e--,al(r,e,o),al(t,e,o)}function Is(r,t,e){return Math.max(r,Math.min(t,e))}function l$(r){return r%2===0?r:r+1}function al(r,t,e){let o=r[t];r[t]=r[e],r[e]=o}function u$(r){let t=0;for(let e=0;e<r.length;e++)t+=r[e];return t}function p$(r,t){let e=Math.random();return t*e+(1-e)*r}function m$(r,t){let e=0;for(let o=0;o<r.length;o++){let n=Number(r[o])-Number(t[o]);e+=n*n}return e}function k(r,t){if(!r)throw new Error(typeof t=="string"?t:t())}function Kt(r,t,e=""){k(We(r,t),()=>e+` Shapes ${r} and ${t} must match`)}function Qe(r){k(r!=null,()=>"The input to the tensor constructor must be a non-null value.")}function gt(r){if(r.length===0)return 1;let t=r[0];for(let e=1;e<r.length;e++)t*=r[e];return t}function f$(r){return r.length===0}function wf(r,t){if(r===t)return!0;if(r==null||t==null||r.length!==t.length)return!1;for(let e=0;e<r.length;e++)if(r[e]!==null&&t[e]!==null&&r[e]!==t[e])return!1;return!0}function We(r,t){if(r===t)return!0;if(r==null||t==null||r.length!==t.length)return!1;for(let e=0;e<r.length;e++)if(r[e]!==t[e])return!1;return!0}function jr(r){return r%1===0}function d$(r){if(Math.tanh!=null)return Math.tanh(r);if(r===1/0)return 1;if(r===-1/0)return-1;{let t=Math.exp(2*r);return(t-1)/(t+1)}}function h$(r){let t=Math.ceil(Math.sqrt(r));return[t,Math.ceil(r/t)]}function g$(r){let t=new Uint32Array(r);for(let e=0;e<r;++e)t[e]=e;return Rg(t),t}function Ho(r,t){return t<=r.length?r:r+" ".repeat(t-r.length)}function x$(r,t=n=>0,e,o){return new Promise((n,s)=>{let a=0,i=()=>{if(r()){n();return}a++;let c=t(a);if(e!=null&&a>=e){s();return}o!=null?o(i,c):setTimeout(i,c)};i()})}function y$(r,t){let e=1,o=-1;for(let s=0;s<r.length;++s)if(r[s]>=0)e*=r[s];else if(r[s]===-1){if(o!==-1)throw Error(`Shapes can only have 1 implicit size. Found -1 at dim ${o} and dim ${s}`);o=s}else if(r[s]<0)throw Error(`Shapes can not be < 0. Found ${r[s]} at dim ${s}`);if(o===-1){if(t>0&&t!==e)throw Error(`Size(${t}) must match the product of shape ${r}`);return r}if(e===0)throw Error(`Cannot infer the missing size in [${r}] when there are 0 elements`);if(t%e!==0)throw Error(`The implicit shape can't be a fractional number. Got ${t} / ${e}`);let n=r.slice();return n[o]=t/e,n}function fo(r,t){let e=t.length;return r=r==null?t.map((o,n)=>n):[].concat(r),k(r.every(o=>o>=-e&&o<e),()=>`All values in axis param must be in range [-${e}, ${e}) but got axis ${r}`),k(r.every(o=>jr(o)),()=>`All values in axis param must be integers but got axis ${r}`),r.map(o=>o<0?e+o:o)}function Nf(r,t){let e=[],o=[],n=t!=null&&Array.isArray(t)&&t.length===0,s=t==null||n?null:fo(t,r).sort(),a=0;for(let i=0;i<r.length;++i){if(s!=null){if(s[a]===i&&r[i]!==1)throw new Error(`Can't squeeze axis ${i} since its dim '${r[i]}' is not 1`);(s[a]==null||s[a]>i)&&r[i]===1&&(e.push(r[i]),o.push(i)),s[a]<=i&&a++}r[i]!==1&&(e.push(r[i]),o.push(i))}return{newShape:e,keptDims:o}}function Tf(r,t){return il(r,t)}function il(r,t){let e=null;if(r==null||r==="float32")e=new Float32Array(t);else if(r==="int32")e=new Int32Array(t);else if(r==="bool")e=new Uint8Array(t);else if(r==="string")e=new Array(t);else throw new Error(`Unknown data type ${r}`);return e}function If(r,t){for(let e=0;e<r.length;e++){let o=r[e];if(isNaN(o)||!isFinite(o))throw Error(`A tensor of type ${t} being uploaded contains ${o}.`)}}function vf(r){return r==="bool"||r==="complex64"||r==="float32"||r==="int32"||r==="string"}function b$(r,t){return!(t==="complex64"||t==="float32"&&r!=="complex64"||t==="int32"&&r!=="float32"&&r!=="complex64"||t==="bool"&&r==="bool")}function vs(r){if(r==="float32"||r==="int32")return 4;if(r==="complex64")return 8;if(r==="bool")return 1;throw new Error(`Unknown dtype ${r}`)}function kf(r){if(r==null)return 0;let t=0;return r.forEach(e=>t+=e.length),t}function ks(r){return typeof r=="string"||r instanceof String}function Ag(r){return typeof r=="boolean"}function Dg(r){return typeof r=="number"}function ho(r){return Array.isArray(r)?ho(r[0]):r instanceof Float32Array?"float32":r instanceof Int32Array||r instanceof Uint8Array||r instanceof Uint8ClampedArray?"int32":Dg(r)?"float32":ks(r)?"string":Ag(r)?"bool":"float32"}function Es(r){return!!(r&&r.constructor&&r.call&&r.apply)}function $s(r,t){for(let e=t;e<r;++e)if(r%e===0)return e;return r}function kr(r){let t=r.length;if(t<2)return[];let e=new Array(t-1);e[t-2]=r[t-1];for(let o=t-3;o>=0;--o)e[o]=e[o+1]*r[o+1];return e}function _g(r,t,e,o=!1){let n=new Array;if(t.length===1){let s=t[0]*(o?2:1);for(let a=0;a<s;a++)n[a]=e[r+a]}else{let s=t[0],a=t.slice(1),i=a.reduce((c,l)=>c*l)*(o?2:1);for(let c=0;c<s;c++)n[c]=_g(r+c*i,a,e,o)}return n}function Uo(r,t,e=!1){if(r.length===0)return t[0];let o=r.reduce((n,s)=>n*s)*(e?2:1);if(o===0)return[];if(o!==t.length)throw new Error(`[${r}] does not match the input size ${t.length}${e?" for a complex tensor":""}.`);return _g(0,r,t,e)}function C$(r,t){if(Array.isArray(r))return r;if(t==="float32")return r instanceof Float32Array?r:new Float32Array(r);if(t==="int32")return r instanceof Int32Array?r:new Int32Array(r);if(t==="bool"||t==="string")return Uint8Array.from(new Int32Array(r));throw new Error(`Unknown dtype ${t}`)}function ec(r,t){let e=Rs(r,t);for(let o=0;o<e.length;o++)e[o]=1;return e}function Rs(r,t){if(t==null||t==="float32"||t==="complex64")return new Float32Array(r);if(t==="int32")return new Int32Array(r);if(t==="bool")return new Uint8Array(r);throw new Error(`Unknown data type ${t}`)}function S$(r,t){let e=r.reduce((o,n)=>o*n,1);if(t==null||t==="float32")return Uo(r,new Float32Array(e));if(t==="int32")return Uo(r,new Int32Array(e));if(t==="bool")return Uo(r,new Uint8Array(e));throw new Error(`Unknown data type ${t}`)}function Vt(r){r.forEach(t=>{k(Number.isInteger(t)&&t>=0,()=>`Tensor must have a shape comprised of positive integers but got shape [${r}].`)})}function w$(r,t,e){if(t===0)return 0;if(t===1)return r[0];let o=r[r.length-1];for(let n=0;n<r.length-1;++n)o+=e[n]*r[n];return o}function N$(r,t,e){if(t===0)return[];if(t===1)return[r];let o=new Array(t);for(let n=0;n<o.length-1;++n)o[n]=Math.floor(r/e[n]),r-=o[n]*e[n];return o[o.length-1]=r,o}function Ko(r){return r&&r.then&&typeof r.then=="function"}var Fg="tfjsflags",rc=class{constructor(t){this.global=t,this.flags={},this.flagRegistry={},this.urlFlags={},this.getQueryParams=I$,this.populateURLFlags()}setPlatform(t,e){this.platform!=null&&(D().getBool("IS_TEST")||D().getBool("PROD")||console.warn(`Platform ${this.platformName} has already been set. Overwriting the platform with ${t}.`)),this.platformName=t,this.platform=e}registerFlag(t,e,o){if(this.flagRegistry[t]={evaluationFn:e,setHook:o},this.urlFlags[t]!=null){let n=this.urlFlags[t];D().getBool("IS_TEST")||D().getBool("PROD")||console.warn(`Setting feature override from URL ${t}: ${n}.`),this.set(t,n)}}async getAsync(t){return t in this.flags?this.flags[t]:(this.flags[t]=await this.evaluateFlag(t),this.flags[t])}get(t){if(t in this.flags)return this.flags[t];let e=this.evaluateFlag(t);if(Ko(e))throw new Error(`Flag ${t} cannot be synchronously evaluated. Please use getAsync() instead.`);return this.flags[t]=e,this.flags[t]}getNumber(t){return this.get(t)}getBool(t){return this.get(t)}getString(t){return this.get(t)}getFlags(){return this.flags}get features(){return this.flags}set(t,e){if(this.flagRegistry[t]==null)throw new Error(`Cannot set flag ${t} as it has not been registered.`);this.flags[t]=e,this.flagRegistry[t].setHook!=null&&this.flagRegistry[t].setHook(e)}evaluateFlag(t){if(this.flagRegistry[t]==null)throw new Error(`Cannot evaluate flag '${t}': no evaluation function found.`);return this.flagRegistry[t].evaluationFn()}setFlags(t){this.flags=Object.assign({},t)}reset(){this.flags={},this.urlFlags={},this.populateURLFlags()}populateURLFlags(){if(typeof this.global>"u"||typeof this.global.location>"u"||typeof this.global.location.search>"u")return;let t=this.getQueryParams(this.global.location.search);Fg in t&&t[Fg].split(",").forEach(o=>{let[n,s]=o.split(":");this.urlFlags[n]=k$(n,s)})}};function I$(r){let t={};return r.replace(/[?&]([^=?&]+)(?:=([^&]*))?/g,(e,...o)=>(v$(t,o[0],o[1]),o.join("="))),t}function v$(r,t,e){r[decodeURIComponent(t)]=decodeURIComponent(e||"")}function k$(r,t){let e=t.toLowerCase();return e==="true"||e==="false"?e==="true":`${+e}`===e?+e:t}function D(){return Ef}var Ef=null;function Og(r){Ef=r}var $f;function Rf(){if($f==null){let r;if(typeof window<"u")r=window;else if(typeof global<"u")r=global;else if(typeof process<"u")r=process;else if(typeof self<"u")r=self;else throw new Error("Could not find a global object");$f=r}return $f}function E$(){let r=Rf();return r._tfGlobals==null&&(r._tfGlobals=new Map),r._tfGlobals}function oc(r,t){let e=E$();if(e.has(r))return e.get(r);{let o=t();return e.set(r,o),e.get(r)}}var qo="Acos",jo="Acosh";var As="AddN";var Ds="ArgMax",_s="ArgMin",Xo="Asin",Yo="Asinh",Zo="Atan",Qo="Atanh",Jo="Atan2",Fs="AvgPool",cl="AvgPoolGrad",Os="AvgPool3D",ll="AvgPool3DGrad",Ps="BatchMatMul",Ls="BatchToSpaceND",Bs="Bincount",tn="BitwiseAnd";var Vs="BroadcastArgs",go="Cast",en="Ceil",rn="ClipByValue",Ms="Complex",zs="ComplexAbs",Ws="Concat",Gs="Conv2D",Us="Conv2DBackpropFilter",Hs="Conv2DBackpropInput",Ks="Conv3D",ul="Conv3DBackpropFilterV2",qs="Conv3DBackpropInputV2";var on="Cosh",js="Cumprod",Xs="Cumsum",Ys="CropAndResize",Zs="DenseBincount",Qs="DepthToSpace",Js="DepthwiseConv2dNative",ta="DepthwiseConv2dNativeBackpropFilter",ea="DepthwiseConv2dNativeBackpropInput",ra="Diag",oa="Dilation2D",Af="Dilation2DBackpropInput",Df="Dilation2DBackpropFilter",Pg="Draw",nn="RealDiv",na="Einsum";var pl="EluGrad";var sn="Equal";var sa="ExpandDims",an="Expm1";var aa="Fill",ia="FlipLeftRight",cn="Floor",ln="FloorDiv",ca="FusedBatchNorm",la="GatherV2",ua="GatherNd",un="Greater",pn="GreaterEqual",xo="Identity",pa="IFFT",ma="Imag",mn="IsFinite",fn="IsInf",dn="IsNan",fa="LeakyRelu",hn="Less",gn="LessEqual",da="LinSpace";var xn="Log1p",yn="LogicalAnd",bn="LogicalNot",Cn="LogicalOr";var ml="LRNGrad";var Sn="Maximum",ha="MaxPool",fl="MaxPoolGrad",ga="MaxPool3D",dl="MaxPool3DGrad",xa="MaxPoolWithArgmax",ya="Mean";var wn="Minimum",ba="MirrorPad";var Ca="Multinomial",Nn="Multiply";var Tn="NotEqual",Sa="NonMaxSuppressionV3",wa="NonMaxSuppressionV4",Na="NonMaxSuppressionV5",Ta="OnesLike",Ia="OneHot",va="Pack",ka="PadV2";var Ea="Prelu",$a="Prod",Ra="RaggedGather",Aa="RaggedRange",Da="RaggedTensorToTensor",_a="Range",Fa="Real",In="Reciprocal",vn="Relu",Oa="Reshape",Pa="ResizeNearestNeighbor",hl="ResizeNearestNeighborGrad",La="ResizeBilinear",gl="ResizeBilinearGrad",kn="Relu6",Ba="Reverse",En="Round",$n="Rsqrt",Va="ScatterNd",Ma="TensorScatterUpdate",za="SearchSorted",Wa="Select",Rn="Selu",Ga="Slice";var An="Sinh",Dn="Sign",_n="Sigmoid",Fn="Softplus",On="Sqrt";var Ua="SpaceToBatchND",Ha="SplitV",Ka="Softmax",qa="SparseFillEmptyRows",ja="SparseReshape",Xa="SparseSegmentMean",Ya="SparseSegmentSum",Za="SparseToDense",Pn="SquaredDifference",xl="Square",Ln="StaticRegexReplace",Qa="StridedSlice",Ja="StringNGrams",ti="StringSplit",ei="StringToHashBucketFast";var Bn="Tanh",yo="Tile",ri="TopK",oi="Transform",bo="Transpose",ni="Unique",si="Unpack",ai="UnsortedSegmentSum";var ii="ZerosLike",Vn="Step",Lg="FromPixels",ci="RotateWithOffset",Mn="_FusedMatMul",zn="FusedConv2D",Wn="FusedDepthwiseConv2D";function Xr(...r){D().getBool("IS_TEST")||D().getBool("PROD")||console.warn(...r)}function $$(...r){D().getBool("IS_TEST")||D().getBool("PROD")||console.log(...r)}var yl=oc("kernelRegistry",()=>new Map),R$=oc("gradRegistry",()=>new Map);function _f(r,t){let e=Vg(r,t);return yl.get(e)}function Ff(r){return R$.get(r)}function Of(r){let t=yl.entries(),e=[];for(;;){let{done:o,value:n}=t.next();if(o)break;let[s,a]=n,[i]=s.split("_");i===r&&e.push(a)}return e}function bl(r){let{kernelName:t,backendName:e}=r,o=Vg(t,e);yl.has(o)&&Xr(`The kernel '${t}' for backend '${e}' is already registered`),yl.set(o,r)}function Vg(r,t){return`${t}_${r}`}var y={};_t(y,{arraysEqual:()=>We,arraysEqualWithNull:()=>wf,assert:()=>k,assertNonNegativeIntegerDimensions:()=>Vt,assertNonNull:()=>Qe,assertShapesMatch:()=>Kt,bytesFromStringArray:()=>kf,bytesPerElement:()=>vs,checkConversionForErrors:()=>If,clamp:()=>Is,computeStrides:()=>kr,convertBackendValuesAndArrayBuffer:()=>C$,createScalarValue:()=>L$,createShuffledIndices:()=>g$,decodeString:()=>fi,distSquared:()=>m$,encodeString:()=>mi,fetch:()=>V$,fingerPrint64:()=>P$,flatten:()=>So,getArrayFromDType:()=>il,getTypedArrayFromDType:()=>Tf,hasEncodingLoss:()=>b$,hexToLong:()=>nc,indexToLoc:()=>N$,inferDtype:()=>ho,inferFromImplicitShape:()=>y$,isBoolean:()=>Ag,isFunction:()=>Es,isInt:()=>jr,isNumber:()=>Dg,isPromise:()=>Ko,isScalarShape:()=>f$,isString:()=>ks,isTypedArray:()=>we,isValidDtype:()=>vf,locToIndex:()=>w$,makeOnesTypedArray:()=>ec,makeZerosNestedTypedArray:()=>S$,makeZerosTypedArray:()=>Rs,nearestDivisor:()=>$s,nearestLargerEven:()=>l$,now:()=>qn,parseAxisParam:()=>fo,randUniform:()=>p$,repeatedTry:()=>x$,rightPad:()=>Ho,shuffle:()=>Rg,shuffleCombo:()=>c$,sizeFromShape:()=>gt,sizeToSquarishShape:()=>h$,squeezeShape:()=>Nf,sum:()=>u$,swap:()=>al,tanh:()=>d$,toNestedArray:()=>Uo,toTypedArray:()=>pi});function Cl(r){return r instanceof Float32Array||r instanceof Int32Array||r instanceof Uint8Array||r instanceof Uint8ClampedArray}var Vf=Sf(Yg());var Kn=Vf.default||Vf;function nc(r){return Kn.fromString(r,!0,16)}var Qg=nc("c3a5c85c97cb3127"),Hn=nc("b492b66fbe98f273"),Te=nc("9ae16a3b2f90404f");function Bf(r){return r.xor(r.shru(47))}function Jg(r,t,e){let o=r.slice(t,t+e);return Kn.fromBytes(Array.from(o),!0,!0)}function Mt(r,t){return Jg(r,t,8)}function Zg(r,t){return Jg(r,t,4)}function le(r,t){return t===0?r:r.shru(t).or(r.shl(64-t))}function Co(r,t,e=nc("9ddfea08eb382d69")){let o=r.xor(t).mul(e);o=o.xor(o.shru(47));let n=t.xor(o).mul(e);return n=n.xor(n.shru(47)),n=n.mul(e),n}function D$(r,t,e,o,n,s){n=n.add(r),s=le(s.add(n).add(o),21);let a=n;return n=n.add(t),n=n.add(e),s=s.add(le(n,44)),[n.add(o),s.add(a)]}function wl(r,t,e,o){return D$(Mt(r,t),Mt(r,t+8),Mt(r,t+16),Mt(r,t+24),e,o)}function _$(r,t=r.length){if(t>=8){let e=Te.add(t*2),o=Mt(r,0).add(Te),n=Mt(r,t-8),s=le(n,37).mul(e).add(o),a=le(o,25).add(n).mul(e);return Co(s,a,e)}if(t>=4){let e=Te.add(t*2),o=Zg(r,0);return Co(o.shl(3).add(t),Zg(r,t-4),e)}if(t>0){let e=r[0],o=r[t>>1],n=r[t-1],s=e+(o<<8),a=t+(n<<2);return Bf(Te.mul(s).xor(Qg.mul(a))).mul(Te)}return Te}function F$(r,t=r.length){let e=Te.add(t*2),o=Mt(r,0).mul(Hn),n=Mt(r,8),s=Mt(r,t-8).mul(e),a=Mt(r,t-16).mul(Te);return Co(le(o.add(n),43).add(le(s,30)).add(a),o.add(le(n.add(Te),18)).add(s),e)}function O$(r,t=r.length){let e=Te.add(t*2),o=Mt(r,0).mul(Te),n=Mt(r,8),s=Mt(r,t-8).mul(e),a=Mt(r,t-16).mul(Te),i=le(o.add(n),43).add(le(s,30)).add(a),c=Co(i,o.add(le(n.add(Te),18)).add(s),e),l=Mt(r,16).mul(e),u=Mt(r,24),p=i.add(Mt(r,t-32)).mul(e),m=c.add(Mt(r,t-24)).mul(e);return Co(le(l.add(u),43).add(le(p,30)).add(m),l.add(le(u.add(o),18)).add(p),e)}function P$(r,t=r.length){let e=Kn.fromNumber(81,!0);if(t<=32)return t<=16?_$(r,t):F$(r,t);if(t<=64)return O$(r,t);let o=e,n=e.mul(Hn).add(113),s=Bf(n.mul(Te).add(113)).mul(Te),a=[Kn.UZERO,Kn.UZERO],i=[Kn.UZERO,Kn.UZERO];o=o.mul(Te).add(Mt(r,0));let c=0,l=(t-1>>6)*64,u=l+(t-1&63)-63;do o=le(o.add(n).add(a[0]).add(Mt(r,c+8)),37).mul(Hn),n=le(n.add(a[1]).add(Mt(r,c+48)),42).mul(Hn),o=o.xor(i[1]),n=n.add(a[0]).add(Mt(r,c+40)),s=le(s.add(i[0]),33).mul(Hn),a=wl(r,c,a[1].mul(Hn),o.add(i[0])),i=wl(r,c+32,s.add(i[1]),n.add(Mt(r,c+16))),[s,o]=[o,s],c+=64;while(c!==l);let p=Hn.add(s.and(255).shl(1));return c=u,i[0]=i[0].add(t-1&63),a[0]=a[0].add(i[0]),i[0]=i[0].add(a[0]),o=le(o.add(n).add(a[0]).add(Mt(r,c+8)),37).mul(p),n=le(n.add(a[1]).add(Mt(r,c+48)),42).mul(p),o=o.xor(i[1].mul(9)),n=n.add(a[0].mul(9).add(Mt(r,c+40))),s=le(s.add(i[0]),33).mul(p),a=wl(r,c,a[1].mul(p),o.add(i[0])),i=wl(r,c+32,s.add(i[1]),n.add(Mt(r,c+16))),[s,o]=[o,s],Co(Co(a[0],i[0],p).add(Bf(n).mul(Qg)).add(s),Co(a[1],i[1],p).add(o),p)}function L$(r,t){return t==="string"?mi(r):pi([r],t)}function B$(r,t){return r instanceof Float32Array&&t==="float32"||r instanceof Int32Array&&t==="int32"||r instanceof Uint8Array&&t==="bool"}function pi(r,t){if(t==="string")throw new Error("Cannot convert a string[] to a TypedArray");if(Array.isArray(r)&&(r=So(r)),D().getBool("DEBUG")&&If(r,t),B$(r,t))return r;if(t==null||t==="float32"||t==="complex64")return new Float32Array(r);if(t==="int32")return new Int32Array(r);if(t==="bool"){let e=new Uint8Array(r.length);for(let o=0;o<e.length;++o)Math.round(r[o])!==0&&(e[o]=1);return e}else throw new Error(`Unknown data type ${t}`)}function qn(){return D().platform.now()}function V$(r,t){return D().platform.fetch(r,t)}function mi(r,t="utf-8"){return t=t||"utf-8",D().platform.encode(r,t)}function fi(r,t="utf-8"){return t=t||"utf-8",D().platform.decode(r,t)}function we(r){return D().platform.isTypedArray!=null?D().platform.isTypedArray(r):Cl(r)}function So(r,t=[],e=!1){if(t==null&&(t=[]),typeof r=="boolean"||typeof r=="number"||typeof r=="string"||Ko(r)||r==null||we(r)&&e)t.push(r);else if(Array.isArray(r)||we(r))for(let o=0;o<r.length;++o)So(r[o],t,e);else{let o=-1;for(let n of Object.keys(r))/^([1-9]+[0-9]*|0)$/.test(n)&&(o=Math.max(o,Number(n)));for(let n=0;n<=o;n++)So(r[n],t,e)}return t}var Nl=class{constructor(t,e){this.backendTimer=t,this.logger=e,e==null&&(this.logger=new Mf)}profileKernel(t,e,o){let n,s=()=>{n=o()},a,i=qn();if(this.backendTimer.timerAvailable())a=this.backendTimer.time(s);else{s();for(let l of n)l.dataSync();a=Promise.resolve({kernelMs:qn()-i})}if(D().getBool("CHECK_COMPUTATION_FOR_ERRORS"))for(let l=0;l<n.length;l++){let u=n[l];u.data().then(p=>{M$(p,u.dtype,t)})}return{kernelName:t,outputs:n,inputs:e,timeMs:a.then(l=>l.kernelMs),extraInfo:a.then(l=>l.getExtraProfileInfo!=null?l.getExtraProfileInfo():"")}}logKernelProfile(t){let{kernelName:e,outputs:o,timeMs:n,inputs:s,extraInfo:a}=t;o.forEach(i=>{Promise.all([i.data(),n,a]).then(c=>{this.logger.logKernelProfile(e,i,c[0],c[1],s,c[2])})})}};function M$(r,t,e){if(t!=="float32")return!1;for(let o=0;o<r.length;o++){let n=r[o];if(isNaN(n)||!isFinite(n))return console.warn(`Found ${n} in the result of '${e}'`),!0}return!1}var Mf=class{logKernelProfile(t,e,o,n,s,a){let i=typeof n=="number"?Ho(`${n}ms`,9):n.error,c=Ho(t,25),l=e.rank,u=e.size,p=Ho(e.shape.toString(),14),m="";for(let f in s){let d=s[f];if(d!=null){let g=d.shape||e.shape,h=g.length;m+=`${f}: ${h}D ${h>0?g:""} `}}console.log(`%c${c}	%c${i}	%c${l}D ${p}	%c${u}	%c${m}	%c${a}`,"font-weight:bold","color:red","color:blue","color: orange","color: green","color: steelblue")}};function tx(r,t,e){let o={},n={};for(let c=0;c<t.length;c++)o[t[c].id]=!0;for(let c=0;c<r.length;c++){let l=r[c],u=l.inputs;for(let p in u){let m=u[p],f=!1;for(let d=0;d<t.length;d++)if(o[m.id]){l.outputs.forEach(g=>o[g.id]=!0),f=!0,n[l.id]=!0;break}if(f)break}}let s={};s[e.id]=!0;let a={};for(let c=r.length-1;c>=0;c--){let l=r[c],u=l.inputs;for(let p=0;p<l.outputs.length;p++)if(s[l.outputs[p].id]){for(let m in u)s[u[m].id]=!0,a[l.id]=!0;break}}let i=[];for(let c=0;c<r.length;c++){let l=r[c];if(n[l.id]&&a[l.id]){let u={};for(let m in l.inputs){let f=l.inputs[m];o[f.id]&&(u[m]=f)}let p=Object.assign({},l);p.inputs=u,p.outputs=l.outputs,i.push(p)}}return i}function ex(r,t,e,o){for(let n=t.length-1;n>=0;n--){let s=t[n],a=[];if(s.outputs.forEach(c=>{let l=r[c.id];l!=null?a.push(l):a.push(null)}),s.gradient==null)throw new Error(`Cannot compute gradient: gradient function not found for ${s.kernelName}.`);let i=s.gradient(a);for(let c in s.inputs){if(!(c in i))throw new Error(`Cannot backprop through input ${c}. Available gradients found: ${Object.keys(i)}.`);let l=e(()=>i[c]());if(l.dtype!=="float32")throw new Error(`Error in gradient for op ${s.kernelName}. The gradient of input ${c} must have 'float32' dtype, but has '${l.dtype}'`);let u=s.inputs[c];if(!We(l.shape,u.shape))throw new Error(`Error in gradient for op ${s.kernelName}. The gradient of input '${c}' has shape '${l.shape}', which does not match the shape of the input '${u.shape}'`);if(r[u.id]==null)r[u.id]=l;else{let p=r[u.id];r[u.id]=o(p,l),p.dispose()}}}}var rx=20,sc=3,zf=7;function ox(r,t,e,o){let n=kr(t),s=z$(r,t,e,n),a=t.length,i=Tl(r,t,e,n,s),c=["Tensor"];return o&&(c.push(`  dtype: ${e}`),c.push(`  rank: ${a}`),c.push(`  shape: [${t}]`),c.push("  values:")),c.push(i.map(l=>"    "+l).join(`
`)),c.join(`
`)}function z$(r,t,e,o){let n=gt(t),s=o[o.length-1],a=new Array(s).fill(0),i=t.length,c=e==="complex64"?ic(r):r;if(i>1)for(let l=0;l<n/s;l++){let u=l*s;for(let p=0;p<s;p++)a[p]=Math.max(a[p],ac(c[u+p],0,e).length)}return a}function ac(r,t,e){let o;return Array.isArray(r)?o=`${parseFloat(r[0].toFixed(zf))} + ${parseFloat(r[1].toFixed(zf))}j`:ks(r)?o=`'${r}'`:e==="bool"?o=nx(r):o=parseFloat(r.toFixed(zf)).toString(),Ho(o,t)}function nx(r){return r===0?"false":"true"}function Tl(r,t,e,o,n,s=!0){let a=e==="complex64"?2:1,i=t[0],c=t.length;if(c===0){if(e==="complex64"){let g=ic(r);return[ac(g[0],0,e)]}return e==="bool"?[nx(r[0])]:[r[0].toString()]}if(c===1){if(i>rx){let h=sc*a,x=Array.from(r.slice(0,h)),b=Array.from(r.slice((i-sc)*a,i*a));return e==="complex64"&&(x=ic(x),b=ic(b)),["["+x.map((N,w)=>ac(N,n[w],e)).join(", ")+", ..., "+b.map((N,w)=>ac(N,n[i-sc+w],e)).join(", ")+"]"]}return["["+(e==="complex64"?ic(r):Array.from(r)).map((h,x)=>ac(h,n[x],e)).join(", ")+"]"]}let l=t.slice(1),u=o.slice(1),p=o[0]*a,m=[];if(i>rx){for(let g=0;g<sc;g++){let h=g*p,x=h+p;m.push(...Tl(r.slice(h,x),l,e,u,n,!1))}m.push("...");for(let g=i-sc;g<i;g++){let h=g*p,x=h+p;m.push(...Tl(r.slice(h,x),l,e,u,n,g===i-1))}}else for(let g=0;g<i;g++){let h=g*p,x=h+p;m.push(...Tl(r.slice(h,x),l,e,u,n,g===i-1))}let f=c===2?",":"";m[0]="["+(i>0?m[0]+f:"");for(let g=1;g<m.length-1;g++)m[g]=" "+m[g]+f;let d=`,
`;for(let g=2;g<c;g++)d+=`
`;return m[m.length-1]=" "+m[m.length-1]+"]"+(s?"":d),m}function ic(r){let t=[];for(let e=0;e<r.length;e+=2)t.push([r[e],r[e+1]]);return t}var It=class{constructor(t,e,o){if(this.dtype=e,this.shape=t.slice(),this.size=gt(t),o!=null){let n=o.length;k(n===this.size,()=>`Length of values '${n}' does not match the size inferred by the shape '${this.size}'.`)}if(e==="complex64")throw new Error("complex64 dtype TensorBuffers are not supported. Please create a TensorBuffer for the real and imaginary parts separately and call tf.complex(real, imag).");this.values=o||il(e,this.size),this.strides=kr(t)}set(t,...e){e.length===0&&(e=[0]),k(e.length===this.rank,()=>`The number of provided coordinates (${e.length}) must match the rank (${this.rank})`);let o=this.locToIndex(e);this.values[o]=t}get(...t){t.length===0&&(t=[0]);let e=0;for(let n of t){if(n<0||n>=this.shape[e]){let s=`Requested out of range element at ${t}.   Buffer shape=${this.shape}`;throw new Error(s)}e++}let o=t[t.length-1];for(let n=0;n<t.length-1;++n)o+=this.strides[n]*t[n];return this.values[o]}locToIndex(t){if(this.rank===0)return 0;if(this.rank===1)return t[0];let e=t[t.length-1];for(let o=0;o<t.length-1;++o)e+=this.strides[o]*t[o];return e}indexToLoc(t){if(this.rank===0)return[];if(this.rank===1)return[t];let e=new Array(this.shape.length);for(let o=0;o<e.length-1;++o)e[o]=Math.floor(t/this.strides[o]),t-=e[o]*this.strides[o];return e[e.length-1]=t,e}get rank(){return this.shape.length}toTensor(){return yr().makeTensor(this.values,this.shape,this.dtype)}},yr=null,di=null,W$=null;function sx(r){yr=r}function ax(r){di=r}function ix(r){W$=r}var qt=class{constructor(t,e,o,n){this.kept=!1,this.isDisposedInternal=!1,this.shape=t.slice(),this.dtype=e||"float32",this.size=gt(t),this.strides=kr(t),this.dataId=o,this.id=n,this.rankType=this.rank<5?this.rank.toString():"higher"}get rank(){return this.shape.length}async buffer(){let t=await this.data();return di.buffer(this.shape,this.dtype,t)}bufferSync(){return di.buffer(this.shape,this.dtype,this.dataSync())}async array(){let t=await this.data();return Uo(this.shape,t,this.dtype==="complex64")}arraySync(){return Uo(this.shape,this.dataSync(),this.dtype==="complex64")}async data(){this.throwIfDisposed();let t=yr().read(this.dataId);if(this.dtype==="string"){let e=await t;try{return e.map(o=>fi(o))}catch{throw new Error("Failed to decode the string bytes into utf-8. To get the original bytes, call tensor.bytes().")}}return t}dataToGPU(t){return this.throwIfDisposed(),yr().readToGPU(this.dataId,t)}dataSync(){this.throwIfDisposed();let t=yr().readSync(this.dataId);if(this.dtype==="string")try{return t.map(e=>fi(e))}catch{throw new Error("Failed to decode the string bytes into utf-8. To get the original bytes, call tensor.bytes().")}return t}async bytes(){this.throwIfDisposed();let t=await yr().read(this.dataId);return this.dtype==="string"?t:new Uint8Array(t.buffer)}dispose(){this.isDisposed||(this.kerasMask&&this.kerasMask.dispose(),yr().disposeTensor(this),this.isDisposedInternal=!0)}get isDisposed(){return this.isDisposedInternal}throwIfDisposed(){if(this.isDisposed)throw new Error("Tensor is disposed.")}print(t=!1){return di.print(this,t)}clone(){return this.throwIfDisposed(),di.clone(this)}toString(t=!1){let e=this.dataSync();return ox(e,this.shape,this.dtype,t)}cast(t){return this.throwIfDisposed(),di.cast(this,t)}variable(t=!0,e,o){return this.throwIfDisposed(),yr().makeVariable(this,t,e,o)}};Object.defineProperty(qt,Symbol.hasInstance,{value:r=>!!r&&r.data!=null&&r.dataSync!=null&&r.throwIfDisposed!=null});function Wf(){return oc("Tensor",()=>qt)}Wf();var Yr=class extends qt{constructor(t,e,o,n){super(t.shape,t.dtype,t.dataId,n),this.trainable=e,this.name=o}assign(t){if(t.dtype!==this.dtype)throw new Error(`dtype of the new value (${t.dtype}) and previous value (${this.dtype}) must match`);if(!We(t.shape,this.shape))throw new Error(`shape of the new value (${t.shape}) and previous value (${this.shape}) must match`);yr().disposeTensor(this),this.dataId=t.dataId,yr().incRef(this,null)}dispose(){yr().disposeVariable(this),this.isDisposedInternal=!0}};Object.defineProperty(Yr,Symbol.hasInstance,{value:r=>r instanceof qt&&r.assign!=null&&r.assign instanceof Function});var Gf;(function(r){r.R0="R0",r.R1="R1",r.R2="R2",r.R3="R3",r.R4="R4",r.R5="R5",r.R6="R6"})(Gf||(Gf={}));var Uf;(function(r){r.float32="float32",r.int32="int32",r.bool="int32",r.complex64="complex64"})(Uf||(Uf={}));var Hf;(function(r){r.float32="float32",r.int32="int32",r.bool="bool",r.complex64="complex64"})(Hf||(Hf={}));var Kf;(function(r){r.float32="float32",r.int32="float32",r.bool="float32",r.complex64="complex64"})(Kf||(Kf={}));var qf;(function(r){r.float32="complex64",r.int32="complex64",r.bool="complex64",r.complex64="complex64"})(qf||(qf={}));var G$={float32:Kf,int32:Uf,bool:Hf,complex64:qf};function te(r,t){if(r==="string"||t==="string"){if(r==="string"&&t==="string")return"string";throw new Error(`Can not upcast ${r} with ${t}`)}return G$[r][t]}function jn(r){return te(r,"int32")}function Il(r){return r!=null&&typeof r=="object"&&"texture"in r&&r.texture instanceof WebGLTexture}function vl(r){return typeof GPUBuffer<"u"&&r!=null&&typeof r=="object"&&"buffer"in r&&r.buffer instanceof GPUBuffer}function ht(r,t){if(r.dtype===t.dtype)return[r,t];let e=te(r.dtype,t.dtype);return[r.cast(e),t.cast(e)]}function cx(r,t){k(r.dtype===t.dtype,()=>`The dtypes of the first(${r.dtype}) and second(${t.dtype}) input must match`)}function kl(r){let t=[];return lx(r,t,new Set),t}function lx(r,t,e){if(r==null)return;if(r instanceof qt){t.push(r);return}if(!U$(r))return;let o=r;for(let n in o){let s=o[n];e.has(s)||(e.add(s),lx(s,t,e))}}function U$(r){return Array.isArray(r)||typeof r=="object"}function jf(r){return r.kernelName!=null}var El=class{constructor(){this.registeredVariables={},this.nextTapeNodeId=0,this.numBytes=0,this.numTensors=0,this.numStringTensors=0,this.numDataBuffers=0,this.gradientDepth=0,this.kernelDepth=0,this.scopeStack=[],this.numDataMovesStack=[],this.nextScopeId=0,this.tensorInfo=new WeakMap,this.profiling=!1,this.activeProfile={newBytes:0,newTensors:0,peakBytes:0,kernels:[],result:null,get kernelNames(){return Array.from(new Set(this.kernels.map(t=>t.name)))}}}dispose(){for(let t in this.registeredVariables)this.registeredVariables[t].dispose()}},cc=class r{constructor(t){this.ENV=t,this.registry={},this.registryFactory={},this.pendingBackendInitId=0,this.state=new El}async ready(){if(this.pendingBackendInit!=null)return this.pendingBackendInit.then(()=>{});if(this.backendInstance!=null)return;let t=this.getSortedBackends();for(let e=0;e<t.length;e++){let o=t[e];if(await this.initializeBackend(o).success){await this.setBackend(o);return}}throw new Error("Could not initialize any backends, all backend initializations failed.")}get backend(){if(this.pendingBackendInit!=null)throw new Error(`Backend '${this.backendName}' has not yet been initialized. Make sure to await tf.ready() or await tf.setBackend() before calling other methods`);if(this.backendInstance==null){let{name:t,asyncInit:e}=this.initializeBackendsAndReturnBest();if(e)throw new Error(`The highest priority backend '${t}' has not yet been initialized. Make sure to await tf.ready() or await tf.setBackend() before calling other methods`);this.setBackend(t)}return this.backendInstance}backendNames(){return Object.keys(this.registryFactory)}findBackend(t){if(!(t in this.registry))if(t in this.registryFactory){let{asyncInit:e}=this.initializeBackend(t);if(e)return null}else return null;return this.registry[t]}findBackendFactory(t){return t in this.registryFactory?this.registryFactory[t].factory:null}registerBackend(t,e,o=1){return t in this.registryFactory?(Xr(`${t} backend was already registered. Reusing existing backend factory.`),!1):(this.registryFactory[t]={factory:e,priority:o},!0)}async setBackend(t){if(this.registryFactory[t]==null)throw new Error(`Backend name '${t}' not found in registry`);if(this.backendName=t,this.registry[t]==null){this.backendInstance=null;let{success:e,asyncInit:o}=this.initializeBackend(t);if(!(o?await e:e))return!1}return this.backendInstance=this.registry[t],this.setupRegisteredKernels(),this.profiler=new Nl(this.backendInstance),!0}setupRegisteredKernels(){Of(this.backendName).forEach(e=>{e.setupFunc!=null&&e.setupFunc(this.backendInstance)})}disposeRegisteredKernels(t){Of(t).forEach(o=>{o.disposeFunc!=null&&o.disposeFunc(this.registry[t])})}initializeBackend(t){let e=this.registryFactory[t];if(e==null)throw new Error(`Cannot initialize backend ${t}, no registration found.`);try{let o=e.factory();if(o&&!(o instanceof qr)&&typeof o.then=="function"){let n=++this.pendingBackendInitId,s=o.then(a=>n<this.pendingBackendInitId?!1:(this.registry[t]=a,this.pendingBackendInit=null,!0)).catch(a=>(n<this.pendingBackendInitId||(this.pendingBackendInit=null,Xr(`Initialization of backend ${t} failed`),Xr(a.stack||a.message)),!1));return this.pendingBackendInit=s,{success:s,asyncInit:!0}}else return this.registry[t]=o,{success:!0,asyncInit:!1}}catch(o){return Xr(`Initialization of backend ${t} failed`),Xr(o.stack||o.message),{success:!1,asyncInit:!1}}}removeBackend(t){if(!(t in this.registryFactory))throw new Error(`${t} backend not found in registry`);this.backendName===t&&this.pendingBackendInit!=null&&this.pendingBackendInitId++,t in this.registry&&(this.disposeRegisteredKernels(t),this.registry[t].dispose(),delete this.registry[t]),delete this.registryFactory[t],this.backendName===t&&(this.pendingBackendInit=null,this.backendName=null,this.backendInstance=null)}getSortedBackends(){if(Object.keys(this.registryFactory).length===0)throw new Error("No backend found in registry.");return Object.keys(this.registryFactory).sort((t,e)=>this.registryFactory[e].priority-this.registryFactory[t].priority)}initializeBackendsAndReturnBest(){let t=this.getSortedBackends();for(let e=0;e<t.length;e++){let o=t[e],{success:n,asyncInit:s}=this.initializeBackend(o);if(s||n)return{name:o,asyncInit:s}}throw new Error("Could not initialize any backends, all backend initializations failed.")}moveData(t,e){let o=this.state.tensorInfo.get(e),n=o.backend,s=this.readSync(e),a=n.refCount(e);n.disposeData(e,!0),o.backend=t,t.move(e,s,o.shape,o.dtype,a),this.shouldCheckForMemLeaks()&&this.state.numDataMovesStack[this.state.numDataMovesStack.length-1]++}tidy(t,e){let o=null;if(e==null){if(typeof t!="function")throw new Error("Please provide a function to tidy()");e=t}else{if(typeof t!="string"&&!(t instanceof String))throw new Error("When calling with two arguments, the first argument to tidy() must be a string");if(typeof e!="function")throw new Error("When calling with two arguments, the 2nd argument to tidy() must be a function");o=t}let n;return this.scopedRun(()=>this.startScope(o),()=>this.endScope(n),()=>(n=e(),n instanceof Promise&&console.error("Cannot return a Promise inside of tidy."),n))}scopedRun(t,e,o){t();try{let n=o();return e(),n}catch(n){throw e(),n}}nextTensorId(){return r.nextTensorId++}nextVariableId(){return r.nextVariableId++}clone(t){let e=v.runKernel(xo,{x:t}),o={x:t},n=a=>({x:()=>{let i="float32",c={x:a},l={dtype:i};return v.runKernel(go,c,l)}}),s=[];return this.addTapeNode(this.state.activeScope.name,o,[e],n,s,{}),e}runKernel(t,e,o){if(this.backendName==null&&this.backend,!(_f(t,this.backendName)!=null))throw new Error(`Kernel '${t}' not registered for backend '${this.backendName}'`);return this.runKernelFunc({kernelName:t,inputs:e,attrs:o})}shouldCheckForMemLeaks(){return this.ENV.getBool("IS_TEST")}checkKernelForMemLeak(t,e,o){let n=this.backend.numDataIds(),s=0;o.forEach(c=>{s+=c.dtype==="complex64"?3:1});let a=this.state.numDataMovesStack[this.state.numDataMovesStack.length-1],i=n-e-s-a;if(i>0)throw new Error(`Backend '${this.backendName}' has an internal memory leak (${i} data ids) after running '${t}'`)}runKernelFunc(t){let e,o=[],n=this.isTapeOn(),s=this.state.numBytes,a=this.state.numTensors;this.shouldCheckForMemLeaks()&&this.state.numDataMovesStack.push(0);let i;this.backendName==null&&this.backend;let c,l=jf(t)?t.kernelName:this.state.activeScope!=null?this.state.activeScope.name:"";if(jf(t)){let{kernelName:d,inputs:g,attrs:h}=t;this.backendName==null&&this.backend;let x=_f(d,this.backendName);k(x!=null,()=>`Cannot find registered kernel '${d}' for backend '${this.backendName}'`),i=()=>{let b=this.backend.numDataIds();c=x.kernelFunc({inputs:g,attrs:h,backend:this.backend});let N=Array.isArray(c)?c:[c];this.shouldCheckForMemLeaks()&&this.checkKernelForMemLeak(d,b,N);let w=N.map(E=>E.rank!=null?E:this.makeTensorFromTensorInfo(E));if(n){let E=this.getTensorsForGradient(d,g,w);o=this.saveTensorsForBackwardMode(E)}return w}}else{let{forwardFunc:d}=t,g=h=>{n&&(o=h.map(x=>this.keep(this.clone(x))))};i=()=>{let h=this.backend.numDataIds();c=this.tidy(()=>d(this.backend,g));let x=Array.isArray(c)?c:[c];return this.shouldCheckForMemLeaks()&&this.checkKernelForMemLeak(l,h,x),x}}let{inputs:u,attrs:p}=t,m=jf(t)?null:t.backwardsFunc,f;return this.scopedRun(()=>this.state.kernelDepth++,()=>this.state.kernelDepth--,()=>{!this.ENV.getBool("DEBUG")&&!this.state.profiling?e=i():(f=this.profiler.profileKernel(l,u,()=>i()),this.ENV.getBool("DEBUG")&&this.profiler.logKernelProfile(f),e=f.outputs)}),n&&this.addTapeNode(l,u,e,m,o,p),this.state.profiling&&this.state.activeProfile.kernels.push({name:l,bytesAdded:this.state.numBytes-s,totalBytesSnapshot:this.state.numBytes,tensorsAdded:this.state.numTensors-a,totalTensorsSnapshot:this.state.numTensors,inputShapes:Object.keys(u).map(d=>u[d]!=null?u[d].shape:null),outputShapes:e.map(d=>d.shape),kernelTimeMs:f.timeMs,extraInfo:f.extraInfo}),Array.isArray(c)?e:e[0]}saveTensorsForBackwardMode(t){return t.map(o=>this.keep(this.clone(o)))}getTensorsForGradient(t,e,o){let n=Ff(t);if(n!=null){let s=n.inputsToSave||[],a=n.outputsToSave||[],i;n.saveAllInputs?(k(Array.isArray(e),()=>"saveAllInputs is true, expected inputs to be an array."),i=Object.keys(e).map(l=>e[l])):i=s.map(l=>e[l]);let c=o.filter((l,u)=>a[u]);return i.concat(c)}return[]}makeTensor(t,e,o,n){if(t==null)throw new Error("Values passed to engine.makeTensor() are null");o=o||"float32",n=n||this.backend;let s=t;o==="string"&&ks(t[0])&&(s=t.map(c=>mi(c)));let a=n.write(s,e,o),i=new qt(e,o,a,this.nextTensorId());if(this.trackTensor(i,n),o==="string"){let c=this.state.tensorInfo.get(a),l=kf(s);this.state.numBytes+=l-c.bytes,c.bytes=l}return i}makeTensorFromDataId(t,e,o,n){o=o||"float32";let s={dataId:t,shape:e,dtype:o};return this.makeTensorFromTensorInfo(s,n)}makeTensorFromTensorInfo(t,e){let{dataId:o,shape:n,dtype:s}=t,a=new qt(n,s,o,this.nextTensorId());return this.trackTensor(a,e),a}makeVariable(t,e=!0,o,n){o=o||this.nextVariableId().toString(),n!=null&&n!==t.dtype&&(t=t.cast(n));let s=new Yr(t,e,o,this.nextTensorId());if(this.state.registeredVariables[s.name]!=null)throw new Error(`Variable with name ${s.name} was already registered`);return this.state.registeredVariables[s.name]=s,this.incRef(s,this.backend),s}trackTensor(t,e){this.state.numTensors++,t.dtype==="string"&&this.state.numStringTensors++;let o=0;t.dtype!=="complex64"&&t.dtype!=="string"&&(o=t.size*vs(t.dtype)),this.state.numBytes+=o,this.state.tensorInfo.has(t.dataId)||(this.state.numDataBuffers++,this.state.tensorInfo.set(t.dataId,{backend:e||this.backend,dtype:t.dtype,shape:t.shape,bytes:o})),t instanceof Yr||this.track(t)}incRef(t,e){this.trackTensor(t,e),this.backend.incRef(t.dataId)}removeDataId(t,e){this.state.tensorInfo.has(t)&&this.state.tensorInfo.get(t).backend===e&&(this.state.tensorInfo.delete(t),this.state.numDataBuffers--)}disposeTensor(t){if(!this.state.tensorInfo.has(t.dataId))return;let e=this.state.tensorInfo.get(t.dataId);if(this.state.numTensors--,t.dtype==="string"&&(this.state.numStringTensors--,this.state.numBytes-=e.bytes),t.dtype!=="complex64"&&t.dtype!=="string"){let o=t.size*vs(t.dtype);this.state.numBytes-=o}e.backend.disposeData(t.dataId)&&this.removeDataId(t.dataId,e.backend)}disposeVariables(){for(let t in this.state.registeredVariables){let e=this.state.registeredVariables[t];this.disposeVariable(e)}}disposeVariable(t){this.disposeTensor(t),this.state.registeredVariables[t.name]!=null&&delete this.state.registeredVariables[t.name]}memory(){let t=this.backend.memory();return t.numTensors=this.state.numTensors,t.numDataBuffers=this.state.numDataBuffers,t.numBytes=this.state.numBytes,this.state.numStringTensors>0&&(t.unreliable=!0,t.reasons==null&&(t.reasons=[]),t.reasons.push("Memory usage by string tensors is approximate (2 bytes per character)")),t}async profile(t){this.state.profiling=!0;let e=this.state.numBytes,o=this.state.numTensors;this.state.activeProfile.kernels=[],this.state.activeProfile.result=await t(),this.state.profiling=!1,this.state.activeProfile.peakBytes=Math.max(...this.state.activeProfile.kernels.map(n=>n.totalBytesSnapshot)),this.state.activeProfile.newBytes=this.state.numBytes-e,this.state.activeProfile.newTensors=this.state.numTensors-o;for(let n of this.state.activeProfile.kernels)n.kernelTimeMs=await n.kernelTimeMs,n.extraInfo=await n.extraInfo;return this.state.activeProfile}isTapeOn(){return this.state.gradientDepth>0&&this.state.kernelDepth===0}addTapeNode(t,e,o,n,s,a){let i={id:this.state.nextTapeNodeId++,kernelName:t,inputs:e,outputs:o,saved:s},c=Ff(t);c!=null&&(n=c.gradFunc),n!=null&&(i.gradient=l=>(l=l.map((u,p)=>{if(u==null){let m=o[p],f=Rs(m.size,m.dtype);return this.makeTensor(f,m.shape,m.dtype)}return u}),n(l.length>1?l:l[0],s,a))),this.state.activeTape.push(i)}keep(t){return t.kept=!0,t}startTape(){this.state.gradientDepth===0&&(this.state.activeTape=[]),this.state.gradientDepth++}endTape(){this.state.gradientDepth--}startScope(t){let e={track:[],name:"unnamed scope",id:this.state.nextScopeId++};t&&(e.name=t),this.state.scopeStack.push(e),this.state.activeScope=e}endScope(t){let e=kl(t),o=new Set(e.map(s=>s.id));for(let s=0;s<this.state.activeScope.track.length;s++){let a=this.state.activeScope.track[s];!a.kept&&!o.has(a.id)&&a.dispose()}let n=this.state.scopeStack.pop();this.state.activeScope=this.state.scopeStack.length===0?null:this.state.scopeStack[this.state.scopeStack.length-1],e.forEach(s=>{!s.kept&&s.scopeId===n.id&&this.track(s)})}gradients(t,e,o,n=!1){if(k(e.length>0,()=>"gradients() received an empty list of xs."),o!=null&&o.dtype!=="float32")throw new Error(`dy must have 'float32' dtype, but has '${o.dtype}'`);let s=this.scopedRun(()=>this.startTape(),()=>this.endTape(),()=>this.tidy("forward",t));k(s instanceof qt,()=>"The result y returned by f() must be a tensor.");let a=tx(this.state.activeTape,e,s);if(!n&&a.length===0&&e.length>0)throw new Error("Cannot compute gradient of y=f(x) with respect to x. Make sure that the f you passed encloses all operations that lead from x to y.");return this.tidy("backward",()=>{let i={};i[s.id]=o??H$(s.shape),ex(i,a,l=>this.tidy(l),K$);let c=e.map(l=>i[l.id]);return this.state.gradientDepth===0&&(this.state.activeTape.forEach(l=>{for(let u of l.saved)u.dispose()}),this.state.activeTape=null),{value:s,grads:c}})}customGrad(t){return k(Es(t),()=>"The f passed in customGrad(f) must be a function."),(...e)=>{k(e.every(i=>i instanceof qt),()=>"The args passed in customGrad(f)(x1, x2,...) must all be tensors");let o,n={};e.forEach((i,c)=>{n[c]=i});let s=(i,c)=>(o=t(...e,c),k(o.value instanceof qt,()=>"The function f passed in customGrad(f) must return an object where `obj.value` is a tensor"),k(Es(o.gradFunc),()=>"The function f passed in customGrad(f) must return an object where `obj.gradFunc` is a function."),o.value),a=(i,c)=>{let l=o.gradFunc(i,c),u=Array.isArray(l)?l:[l];k(u.length===e.length,()=>"The function f passed in customGrad(f) must return an object where `obj.gradFunc` is a function that returns the same number of tensors as inputs passed to f(...)."),k(u.every(m=>m instanceof qt),()=>"The function f passed in customGrad(f) must return an object where `obj.gradFunc` is a function that returns a list of only tensors.");let p={};return u.forEach((m,f)=>{p[f]=()=>m}),p};return this.runKernelFunc({forwardFunc:s,backwardsFunc:a,inputs:n})}}readSync(t){return this.state.tensorInfo.get(t).backend.readSync(t)}read(t){return this.state.tensorInfo.get(t).backend.read(t)}readToGPU(t,e){return this.state.tensorInfo.get(t).backend.readToGPU(t,e)}async time(t){let e=qn(),o=await this.backend.time(t);return o.wallMs=qn()-e,o}track(t){return this.state.activeScope!=null&&(t.scopeId=this.state.activeScope.id,this.state.activeScope.track.push(t)),t}get registeredVariables(){return this.state.registeredVariables}reset(){this.pendingBackendInitId++,this.state.dispose(),this.ENV.reset(),this.state=new El;for(let t in this.registry)this.disposeRegisteredKernels(t),this.registry[t].dispose(),delete this.registry[t];this.backendName=null,this.backendInstance=null,this.pendingBackendInit=null}};cc.nextTensorId=0;cc.nextVariableId=0;function H$(r){let t=ec(gt(r),"float32");return v.makeTensor(t,r,"float32")}function Xf(){let r=Rf();if(r._tfengine==null){let t=new rc(r);r._tfengine=new cc(t)}return Og(r._tfengine.ENV),sx(()=>r._tfengine),r._tfengine}var v=Xf();function K$(r,t){let e={a:r,b:t};return v.runKernel("Add",e)}var wo={};_t(wo,{isBrowser:()=>Zf,isMobile:()=>X$,mockIsMobile:()=>j$});function q$(){return typeof navigator<"u"&&navigator!=null}var Yf;function j$(r){Yf=r}function X$(r){if(Yf!==void 0)return Yf;if(r||q$()){if(r||(r=navigator),r.product==="ReactNative")return!0;let t=r.userAgent||r.vendor||(typeof window<"u"?window.opera:"");if(!t){let e=r;return e.userAgentData&&e.userAgentData.mobile}return/(android|bb\d+|meego).+mobile|avantgo|bada\/|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|mobile.+firefox|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|re)\/|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows ce|xda|xiino/i.test(t)||/1207|6310|6590|3gso|4thp|50[1-6]i|770s|802s|a wa|abac|ac(er|oo|s\-)|ai(ko|rn)|al(av|ca|co)|amoi|an(ex|ny|yw)|aptu|ar(ch|go)|as(te|us)|attw|au(di|\-m|r |s )|avan|be(ck|ll|nq)|bi(lb|rd)|bl(ac|az)|br(e|v)w|bumb|bw\-(n|u)|c55\/|capi|ccwa|cdm\-|cell|chtm|cldc|cmd\-|co(mp|nd)|craw|da(it|ll|ng)|dbte|dc\-s|devi|dica|dmob|do(c|p)o|ds(12|\-d)|el(49|ai)|em(l2|ul)|er(ic|k0)|esl8|ez([4-7]0|os|wa|ze)|fetc|fly(\-|_)|g1 u|g560|gene|gf\-5|g\-mo|go(\.w|od)|gr(ad|un)|haie|hcit|hd\-(m|p|t)|hei\-|hi(pt|ta)|hp( i|ip)|hs\-c|ht(c(\-| |_|a|g|p|s|t)|tp)|hu(aw|tc)|i\-(20|go|ma)|i230|iac( |\-|\/)|ibro|idea|ig01|ikom|im1k|inno|ipaq|iris|ja(t|v)a|jbro|jemu|jigs|kddi|keji|kgt( |\/)|klon|kpt |kwc\-|kyo(c|k)|le(no|xi)|lg( g|\/(k|l|u)|50|54|\-[a-w])|libw|lynx|m1\-w|m3ga|m50\/|ma(te|ui|xo)|mc(01|21|ca)|m\-cr|me(rc|ri)|mi(o8|oa|ts)|mmef|mo(01|02|bi|de|do|t(\-| |o|v)|zz)|mt(50|p1|v )|mwbp|mywa|n10[0-2]|n20[2-3]|n30(0|2)|n50(0|2|5)|n7(0(0|1)|10)|ne((c|m)\-|on|tf|wf|wg|wt)|nok(6|i)|nzph|o2im|op(ti|wv)|oran|owg1|p800|pan(a|d|t)|pdxg|pg(13|\-([1-8]|c))|phil|pire|pl(ay|uc)|pn\-2|po(ck|rt|se)|prox|psio|pt\-g|qa\-a|qc(07|12|21|32|60|\-[2-7]|i\-)|qtek|r380|r600|raks|rim9|ro(ve|zo)|s55\/|sa(ge|ma|mm|ms|ny|va)|sc(01|h\-|oo|p\-)|sdk\/|se(c(\-|0|1)|47|mc|nd|ri)|sgh\-|shar|sie(\-|m)|sk\-0|sl(45|id)|sm(al|ar|b3|it|t5)|so(ft|ny)|sp(01|h\-|v\-|v )|sy(01|mb)|t2(18|50)|t6(00|10|18)|ta(gt|lk)|tcl\-|tdg\-|tel(i|m)|tim\-|t\-mo|to(pl|sh)|ts(70|m\-|m3|m5)|tx\-9|up(\.b|g1|si)|utst|v400|v750|veri|vi(rg|te)|vk(40|5[0-3]|\-v)|vm40|voda|vulc|vx(52|53|60|61|70|80|81|83|85|98)|w3c(\-| )|webc|whit|wi(g |nc|nw)|wmlb|wonu|x700|yas\-|your|zeto|zte\-/i.test(t.substr(0,4))}return!1}function Zf(){return typeof window<"u"&&window.document!=null||typeof WorkerGlobalScope<"u"}var $e=D();$e.registerFlag("DEBUG",()=>!1,r=>{r&&console.warn("Debugging mode is ON. The output of every math call will be downloaded to CPU and checked for NaNs. This significantly impacts performance.")});$e.registerFlag("IS_BROWSER",()=>Zf());$e.registerFlag("IS_NODE",()=>typeof process<"u"&&typeof process.versions<"u"&&typeof process.versions.node<"u");$e.registerFlag("IS_CHROME",()=>typeof navigator<"u"&&navigator!=null&&navigator.userAgent!=null&&/Chrome/.test(navigator.userAgent)&&/Google Inc/.test(navigator.vendor));$e.registerFlag("IS_SAFARI",()=>typeof navigator<"u"&&navigator!=null&&navigator.userAgent!=null&&/Safari/.test(navigator.userAgent)&&/Apple/.test(navigator.vendor));$e.registerFlag("PROD",()=>!1);$e.registerFlag("TENSORLIKE_CHECK_SHAPE_CONSISTENCY",()=>$e.getBool("DEBUG"));$e.registerFlag("DEPRECATION_WARNINGS_ENABLED",()=>!0);$e.registerFlag("IS_TEST",()=>!1);$e.registerFlag("CHECK_COMPUTATION_FOR_ERRORS",()=>$e.getBool("DEBUG"));$e.registerFlag("WRAP_TO_IMAGEBITMAP",()=>!1);$e.registerFlag("CANVAS2D_WILL_READ_FREQUENTLY_FOR_GPU",()=>!1);$e.registerFlag("USE_SETTIMEOUTCUSTOM",()=>!1);function Re(r,t){let e=r;if(we(r))return t==="string"?[]:[r.length];if(Il(r)){let n=r.channels||"RGBA";return[r.height,r.width*n.length]}else if(vl(r))return[r.buffer.size/(t==null?4:vs(t))];if(!Array.isArray(r))return[];let o=[];for(;Array.isArray(e)||we(e)&&t!=="string";)o.push(e.length),e=e[0];return Array.isArray(r)&&D().getBool("TENSORLIKE_CHECK_SHAPE_CONSISTENCY")&&px(r,o,[]),o}function px(r,t,e){if(e=e||[],!Array.isArray(r)&&!we(r)){k(t.length===0,()=>`Element arr[${e.join("][")}] is a primitive, but should be an array/TypedArray of ${t[0]} elements`);return}k(t.length>0,()=>`Element arr[${e.join("][")}] should be a primitive, but is an array of ${r.length} elements`),k(r.length===t[0],()=>`Element arr[${e.join("][")}] should have ${t[0]} elements, but has ${r.length} elements`);let o=t.slice(1);for(let n=0;n<r.length;++n)px(r[n],o,e.concat(n))}function ux(r,t,e,o){if(r!=="string_or_numeric"){if(r==null)throw new Error("Expected dtype cannot be null.");if(r!=="numeric"&&r!==t||r==="numeric"&&t==="string")throw new Error(`Argument '${e}' passed to '${o}' must be ${r} tensor, but got ${t} tensor`)}}function S(r,t,e,o="numeric"){if(r instanceof Wf())return ux(o,r.dtype,t,e),r;let n=ho(r);if(n!=="string"&&["bool","int32","float32"].indexOf(o)>=0&&(n=o),ux(o,n,t,e),r==null||!we(r)&&!Array.isArray(r)&&typeof r!="number"&&typeof r!="boolean"&&typeof r!="string"){let c=r==null?"null":r.constructor.name;throw new Error(`Argument '${t}' passed to '${e}' must be a Tensor or TensorLike, but got '${c}'`)}let s=Re(r,n);!we(r)&&!Array.isArray(r)&&(r=[r]);let i=n!=="string"?pi(r,n):So(r,[],!0);return v.makeTensor(i,s,n)}function Yn(r,t,e,o="numeric"){if(!Array.isArray(r))throw new Error(`Argument ${t} passed to ${e} must be a \`Tensor[]\` or \`TensorLike[]\``);return r.map((s,a)=>S(s,`${t}[${a}]`,e,o))}var Qf="__op";function T(r){let t=Object.keys(r);if(t.length!==1)throw new Error(`Please provide an object with a single key (operation name) mapping to a function. Got an object with ${t.length} keys.`);let e=t[0],o=r[e];e.endsWith("_")&&(e=e.substring(0,e.length-1)),e=e+Qf;let n=(...s)=>{v.startScope(e);try{let a=o(...s);return Ko(a)&&console.error("Cannot return a Promise inside of tidy."),v.endScope(a),a}catch(a){throw v.endScope(null),a}};return Object.defineProperty(n,"name",{value:e,configurable:!0}),n}function Y$(r,t){let e=S(r,"real","complex"),o=S(t,"imag","complex");Kt(e.shape,o.shape,`real and imag shapes, ${e.shape} and ${o.shape}, must match in call to tf.complex().`);let n={real:e,imag:o};return v.runKernel(Ms,n)}var Ae=T({complex_:Y$});function Ie(r,t,e,o){if(o==null)o=ho(r);else if(o==="complex64")throw new Error("Cannot construct a complex64 tensor directly. Please use tf.complex(real, imag).");if(vl(r)||Il(r)){if(o!=="float32"&&o!=="int32")throw new Error(`Creating tensor from GPU data only supports 'float32'|'int32' dtype, while the dtype is ${o}.`);return v.backend.createTensorFromGPUData(r,t||e,o)}if(!we(r)&&!Array.isArray(r)&&typeof r!="number"&&typeof r!="boolean"&&typeof r!="string")throw new Error("values passed to tensor(values) must be a number/boolean/string or an array of numbers/booleans/strings, or a TypedArray");if(t!=null){Vt(t);let n=gt(t),s=gt(e);k(n===s,()=>`Based on the provided shape, [${t}], the tensor should have ${n} values but has ${s}`);for(let a=0;a<e.length;++a){let i=e[a],c=a===e.length-1?i!==gt(t.slice(a)):!0;k(e[a]===t[a]||!c,()=>`Error creating a new Tensor. Inferred shape (${e}) does not match the provided shape (${t}). `)}}return!we(r)&&!Array.isArray(r)&&(r=[r]),t=t||e,r=o!=="string"?pi(r,o):So(r,[],!0),v.makeTensor(r,t,o)}function ve(r,t,e){let o=Re(r,e);return Ie(r,t,o,e)}var Zr={float32:4,float16:2,int32:4,uint16:2,uint8:1,bool:1,complex64:8};var ge=class r{static join(t){return new r(t).slice()}constructor(t){if(this.shards=[],this.previousShardIndex=0,t==null||(t instanceof Array||(t=[t]),t=t.map(o=>we(o)?o.buffer:o),t.length===0))return;this.bufferUniformSize=t[0].byteLength;let e=0;for(let o=0;o<t.length;o++){let n=t[o];o!==t.length-1&&n.byteLength!==this.bufferUniformSize&&(this.bufferUniformSize=void 0);let s=e+n.byteLength;this.shards.push({buffer:n,start:e,end:s}),e=s}this.shards.length===0&&(this.byteLength=0),this.byteLength=this.shards[this.shards.length-1].end}slice(t=0,e=this.byteLength){if(this.shards.length===0)return new ArrayBuffer(0);if(t=isNaN(Number(t))?0:t,e=isNaN(Number(e))?0:e,t=Math.max(0,t),e=Math.min(this.byteLength,e),e<=t)return new ArrayBuffer(0);let o=this.findShardForByte(t);if(o===-1)throw new Error(`Could not find start shard for byte ${t}`);let n=e-t,s=new ArrayBuffer(n),a=new Uint8Array(s),i=0;for(let c=o;c<this.shards.length;c++){let l=this.shards[c],p=t+i-l.start,m=i,d=Math.min(e,l.end)-l.start,g=new Uint8Array(l.buffer,p,d-p);if(a.set(g,m),i+=g.length,e<l.end)break}return s}findShardForByte(t){if(this.shards.length===0||t<0||t>=this.byteLength)return-1;if(this.bufferUniformSize!=null)return this.previousShardIndex=Math.floor(t/this.bufferUniformSize),this.previousShardIndex;function e(n){return t<n.start?-1:t>=n.end?1:0}if(e(this.shards[this.previousShardIndex])===0)return this.previousShardIndex;let o=Z$(this.shards,e);return o===-1?-1:(this.previousShardIndex=o,this.previousShardIndex)}};function Z$(r,t){let e=0,o=r.length;for(;e<=o;){let n=Math.floor((o-e)/2)+e,s=t(r[n]);if(s===0)return n;s<0?o=n:e=n+1}return-1}function Q$(r){D().getBool("DEPRECATION_WARNINGS_ENABLED")&&console.warn(r+" You can disable deprecation warnings with tf.disableDeprecationWarnings().")}ix(Q$);function ir(){return v}function dt(r,t){return v.tidy(r,t)}function jt(r){kl(r).forEach(e=>e.dispose())}function De(r){return v.keep(r)}function J$(){return v.ready()}function Jf(){return v.backendName}function $l(r,t,e=1){return v.registerBackend(r,t,e)}function mx(){return v.backend}var No=4;async function hx(r,t){let e=[],o=[],n=Array.isArray(r)?r.map(a=>a.name):Object.keys(r);for(let a=0;a<n.length;++a){let i=n[a],c=Array.isArray(r)?r[a].tensor:r[i];if(c.dtype!=="float32"&&c.dtype!=="int32"&&c.dtype!=="bool"&&c.dtype!=="string"&&c.dtype!=="complex64")throw new Error(`Unsupported dtype in weight '${i}': ${c.dtype}`);let l={name:i,shape:c.shape,dtype:c.dtype};if(c.dtype==="string"){let u=new Promise(async p=>{let m=await c.bytes(),f=m.reduce((h,x)=>h+x.length,0)+No*m.length,d=new Uint8Array(f),g=0;for(let h=0;h<m.length;h++){let x=m[h],b=new Uint8Array(new Uint32Array([x.length]).buffer);d.set(b,g),g+=No,d.set(x,g),g+=x.length}p(d)});o.push(u)}else o.push(c.data());t!=null&&(l.group=t),e.push(l)}let s=await Promise.all(o);return{data:r2(s),specs:e}}function Rl(r,t){let e=new ge(r),o={},n=0;for(let s of t){let a=t2(s,(i,c)=>e.slice(n+i,n+c));o[s.name]=gx(s,e.slice(n,n+a)),n+=a}return o}function t2(r,t){let e=gt(r.shape),o;if("quantization"in r){let n=r.quantization;o=Zr[n.dtype]}else if(r.dtype==="string"){let n=0;for(let s=0;s<e;s++)n+=No+new Uint32Array(t(n,n+No))[0];return n}else o=Zr[r.dtype];return e*o}async function e2(r,t){let e=gt(r.shape),o;if("quantization"in r){let n=r.quantization;o=Zr[n.dtype]}else if(r.dtype==="string"){let n=0;for(let s=0;s<e;s++)n+=No+new Uint32Array(await t(n,n+No))[0];return n}else o=Zr[r.dtype];return e*o}function gx(r,t){let e=r.name,o=r.dtype,n=r.shape,s=gt(n),a,i=0;if("quantization"in r){let c=r.quantization;if(c.dtype==="uint8"||c.dtype==="uint16"){if(!("min"in c&&"scale"in c))throw new Error(`Weight ${r.name} with quantization ${c.dtype} doesn't have corresponding metadata min and scale.`)}else if(c.dtype==="float16"){if(o!=="float32")throw new Error(`Weight ${r.name} is quantized with ${c.dtype} which only supports weights of type float32 not ${o}.`)}else throw new Error(`Weight ${r.name} has unknown quantization dtype ${c.dtype}. Supported quantization dtypes are: 'uint8', 'uint16', and 'float16'.`);let l=Zr[c.dtype],u=c.dtype==="uint8"?new Uint8Array(t):new Uint16Array(t);if(o==="float32")if(c.dtype==="uint8"||c.dtype==="uint16"){a=new Float32Array(u.length);for(let p=0;p<u.length;p++){let m=u[p];a[p]=m*c.scale+c.min}}else if(c.dtype==="float16")a=a2()(u);else throw new Error(`Unsupported quantization type ${c.dtype} for weight type float32.`);else if(o==="int32"){if(c.dtype!=="uint8"&&c.dtype!=="uint16")throw new Error(`Unsupported quantization type ${c.dtype} for weight type int32.`);a=new Int32Array(u.length);for(let p=0;p<u.length;p++){let m=u[p];a[p]=Math.round(m*c.scale+c.min)}}else throw new Error(`Unsupported dtype in weight '${e}': ${o}`);i+=s*l}else if(o==="string"){let c=gt(r.shape);a=[];for(let l=0;l<c;l++){let u=new Uint32Array(t.slice(i,i+No))[0];i+=No;let p=new Uint8Array(t.slice(i,i+u));a.push(p),i+=u}}else{let c=Zr[o];if(o==="float32")a=new Float32Array(t);else if(o==="int32")a=new Int32Array(t);else if(o==="bool")a=new Uint8Array(t);else if(o==="complex64"){a=new Float32Array(t);let l=new Float32Array(a.length/2),u=new Float32Array(a.length/2);for(let d=0;d<l.length;d++)l[d]=a[d*2],u[d]=a[d*2+1];let p=ve(l,n,"float32"),m=ve(u,n,"float32"),f=Ae(p,m);return p.dispose(),m.dispose(),f}else throw new Error(`Unsupported dtype in weight '${e}': ${o}`);i+=s*c}return ve(a,n,o)}async function fx(r,t,e){let o=new Uint8Array(t);for(;o.byteLength<e;){let{done:n,value:s}=await r.read();if(n&&s==null){let i=e-o.byteLength;throw new Error(`Reader is done but ${i} bytes are still expected`)}let a=new Uint8Array(o.length+s.byteLength);a.set(o,0),a.set(new Uint8Array(s),o.length),o=a}return o.buffer}async function Al(r,t){let e={},o=r.getReader(),n=new ArrayBuffer(0);for(let s of t){let a=await e2(s,async(l,u)=>(n=await fx(o,n,u),n.slice(l,u)));n=await fx(o,n,a);let i=n.slice(0,a);n=n.slice(a);let c=gx(s,i);if(e[s.name]=c,Jf()==="webgpu"){let l=mx();"uploadToGPU"in l&&gt(c.shape)>=D().get("WEBGPU_CPU_HANDOFF_SIZE_THRESHOLD")&&l.uploadToGPU(c.dataId)}}return e}function r2(r){if(r===null)throw new Error(`Invalid input value: ${JSON.stringify(r)}`);let t=0,e=[];r.forEach(s=>{if(t+=s.byteLength,e.push(s.byteLength===s.buffer.byteLength?s:new s.constructor(s)),!(s instanceof Float32Array||s instanceof Int32Array||s instanceof Uint8Array))throw new Error(`Unsupported TypedArray subtype: ${s.constructor.name}`)});let o=new Uint8Array(t),n=0;return e.forEach(s=>{o.set(new Uint8Array(s.buffer),n),n+=s.byteLength}),o.buffer}var td=typeof Buffer<"u"&&(typeof Blob>"u"||typeof atob>"u"||typeof btoa>"u");function dx(r){return td?Buffer.byteLength(r,"utf8"):new Blob([r]).size}function xx(r){if(td)return Buffer.from(r).toString("base64");let t=new Uint8Array(r),e="";for(let o=0,n=t.length;o<n;o++)e+=String.fromCharCode(t[o]);return btoa(e)}function yx(r){if(td){let o=Buffer.from(r,"base64");return o.buffer.slice(o.byteOffset,o.byteOffset+o.byteLength)}let t=atob(r),e=new Uint8Array(t.length);for(let o=0;o<t.length;++o)e.set([t.charCodeAt(o)],o);return e.buffer}function bx(r){return ge.join(r)}function ed(r){for(r=r.trim();r.endsWith("/");)r=r.slice(0,r.length-1);let e=r.split("/");return e[e.length-1]}function Dl(r,t){let e={modelTopology:r.modelTopology,format:r.format,generatedBy:r.generatedBy,convertedBy:r.convertedBy,weightsManifest:t};return r.signature!=null&&(e.signature=r.signature),r.userDefinedMetadata!=null&&(e.userDefinedMetadata=r.userDefinedMetadata),r.modelInitializer!=null&&(e.modelInitializer=r.modelInitializer),r.initializerSignature!=null&&(e.initializerSignature=r.initializerSignature),r.trainingConfig!=null&&(e.trainingConfig=r.trainingConfig),e}function rd(r,t,e){let o={modelTopology:r.modelTopology,format:r.format,generatedBy:r.generatedBy,convertedBy:r.convertedBy};if(r.trainingConfig!=null&&(o.trainingConfig=r.trainingConfig),r.weightsManifest!=null){if(!t)throw new Error("modelJSON has weightsManifest but weightSpecs is null");if(!e)throw new Error("modelJSON has weightsManifest but weightData is null");o.weightSpecs=t,o.weightData=e}return r.signature!=null&&(o.signature=r.signature),r.userDefinedMetadata!=null&&(o.userDefinedMetadata=r.userDefinedMetadata),r.modelInitializer!=null&&(o.modelInitializer=r.modelInitializer),r.initializerSignature!=null&&(o.initializerSignature=r.initializerSignature),o}async function hi(r,t){let e,o;return r.weightsManifest!=null&&([e,o]=await t(r.weightsManifest)),rd(r,e,o)}function Er(r){if(r.modelTopology instanceof ArrayBuffer)throw new Error("Expected JSON model topology, received ArrayBuffer.");return{dateSaved:new Date,modelTopologyType:"JSON",modelTopologyBytes:r.modelTopology==null?0:dx(JSON.stringify(r.modelTopology)),weightSpecsBytes:r.weightSpecs==null?0:dx(JSON.stringify(r.weightSpecs)),weightDataBytes:r.weightData==null?0:new ge(r.weightData).byteLength}}function lc(r){let t=[];for(let e of r)t.push(...e.weights);return t}function o2(){let r=e=>{let o=e<<13,n=0;for(;(o&8388608)===0;)n-=8388608,o<<=1;return o&=-8388609,n+=947912704,o|n},t=new Uint32Array(2048);t[0]=0;for(let e=1;e<1024;e++)t[e]=r(e);for(let e=1024;e<2048;e++)t[e]=939524096+(e-1024<<13);return t}function n2(){let r=new Uint32Array(64);r[0]=0,r[31]=1199570944,r[32]=2147483648,r[63]=3347054592;for(let t=1;t<31;t++)r[t]=t<<23;for(let t=33;t<63;t++)r[t]=2147483648+(t-32<<23);return r}function s2(){let r=new Uint32Array(64);for(let t=0;t<64;t++)r[t]=1024;return r[0]=r[32]=0,r}function a2(){let r=o2(),t=n2(),e=s2();return o=>{let n=new ArrayBuffer(4*o.length),s=new Uint32Array(n);for(let a=0;a<o.length;a++){let i=o[a],c=r[e[i>>10]+(i&1023)]+t[i>>10];s[a]=c}return new Float32Array(n)}}var ae=class r{constructor(){this.saveRouters=[],this.loadRouters=[]}static getInstance(){return r.instance==null&&(r.instance=new r),r.instance}static registerSaveRouter(t){r.getInstance().saveRouters.push(t)}static registerLoadRouter(t){r.getInstance().loadRouters.push(t)}static getSaveHandlers(t){return r.getHandlers(t,"save")}static getLoadHandlers(t,e){return r.getHandlers(t,"load",e)}static getHandlers(t,e,o){let n=[];return(e==="load"?r.getInstance().loadRouters:r.getInstance().saveRouters).forEach(a=>{let i=a(t,o);i!==null&&n.push(i)}),n}},Cx=r=>ae.registerSaveRouter(r),Sx=r=>ae.registerLoadRouter(r),wx=r=>ae.getSaveHandlers(r),Nx=(r,t)=>ae.getLoadHandlers(r,t);var od="tensorflowjs",nd=1,Zn="models_store",To="model_info_store";function Tx(){if(!D().getBool("IS_BROWSER"))throw new Error("Failed to obtain IndexedDB factory because the current environmentis not a web browser.");let r=typeof window>"u"?self:window,t=r.indexedDB||r.mozIndexedDB||r.webkitIndexedDB||r.msIndexedDB||r.shimIndexedDB;if(t==null)throw new Error("The current browser does not appear to support IndexedDB.");return t}function sd(r){let t=r.result;t.createObjectStore(Zn,{keyPath:"modelPath"}),t.createObjectStore(To,{keyPath:"modelPath"})}var $r=class{constructor(t){if(this.indexedDB=Tx(),t==null||!t)throw new Error("For IndexedDB, modelPath must not be null, undefined or empty.");this.modelPath=t}async save(t){if(t.modelTopology instanceof ArrayBuffer)throw new Error("BrowserLocalStorage.save() does not support saving model topology in binary formats yet.");return this.databaseAction(this.modelPath,t)}async load(){return this.databaseAction(this.modelPath)}databaseAction(t,e){return new Promise((o,n)=>{let s=this.indexedDB.open(od,nd);s.onupgradeneeded=()=>sd(s),s.onsuccess=()=>{let a=s.result;if(e==null){let i=a.transaction(Zn,"readonly"),l=i.objectStore(Zn).get(this.modelPath);l.onsuccess=()=>{if(l.result==null)return a.close(),n(new Error(`Cannot find model with path '${this.modelPath}' in IndexedDB.`));o(l.result.modelArtifacts)},l.onerror=u=>(a.close(),n(l.error)),i.oncomplete=()=>a.close()}else{e.weightData=ge.join(e.weightData);let i=Er(e),c=a.transaction(To,"readwrite"),l=c.objectStore(To),u;try{u=l.put({modelPath:this.modelPath,modelArtifactsInfo:i})}catch(m){return n(m)}let p;u.onsuccess=()=>{p=a.transaction(Zn,"readwrite");let m=p.objectStore(Zn),f;try{f=m.put({modelPath:this.modelPath,modelArtifacts:e,modelArtifactsInfo:i})}catch(d){return n(d)}f.onsuccess=()=>o({modelArtifactsInfo:i}),f.onerror=d=>{l=c.objectStore(To);let g=l.delete(this.modelPath);g.onsuccess=()=>(a.close(),n(f.error)),g.onerror=h=>(a.close(),n(f.error))}},u.onerror=m=>(a.close(),n(u.error)),c.oncomplete=()=>{p==null?a.close():p.oncomplete=()=>a.close()}}},s.onerror=a=>n(s.error)})}};$r.URL_SCHEME="indexeddb://";var Ix=r=>D().getBool("IS_BROWSER")&&!Array.isArray(r)&&r.startsWith($r.URL_SCHEME)?i2(r.slice($r.URL_SCHEME.length)):null;ae.registerSaveRouter(Ix);ae.registerLoadRouter(Ix);function i2(r){return new $r(r)}function c2(r){return r.startsWith($r.URL_SCHEME)?r.slice($r.URL_SCHEME.length):r}var _l=class{constructor(){this.indexedDB=Tx()}async listModels(){return new Promise((t,e)=>{let o=this.indexedDB.open(od,nd);o.onupgradeneeded=()=>sd(o),o.onsuccess=()=>{let n=o.result,s=n.transaction(To,"readonly"),i=s.objectStore(To).getAll();i.onsuccess=()=>{let c={};for(let l of i.result)c[l.modelPath]=l.modelArtifactsInfo;t(c)},i.onerror=c=>(n.close(),e(i.error)),s.oncomplete=()=>n.close()},o.onerror=n=>e(o.error)})}async removeModel(t){return t=c2(t),new Promise((e,o)=>{let n=this.indexedDB.open(od,nd);n.onupgradeneeded=()=>sd(n),n.onsuccess=()=>{let s=n.result,a=s.transaction(To,"readwrite"),i=a.objectStore(To),c=i.get(t),l;c.onsuccess=()=>{if(c.result==null)return s.close(),o(new Error(`Cannot find model with path '${t}' in IndexedDB.`));{let u=i.delete(t),p=()=>{l=s.transaction(Zn,"readwrite");let f=l.objectStore(Zn).delete(t);f.onsuccess=()=>e(c.result.modelArtifactsInfo),f.onerror=d=>o(c.error)};u.onsuccess=p,u.onerror=m=>(p(),s.close(),o(c.error))}},c.onerror=u=>(s.close(),o(c.error)),a.oncomplete=()=>{l==null?s.close():l.oncomplete=()=>s.close()}},n.onerror=s=>o(n.error)})}};var Qr="/",gi="tensorflowjs_models",vx="info",l2="model_topology",u2="weight_specs",p2="weight_data",m2="model_metadata";function kx(r){return{info:[gi,r,vx].join(Qr),topology:[gi,r,l2].join(Qr),weightSpecs:[gi,r,u2].join(Qr),weightData:[gi,r,p2].join(Qr),modelMetadata:[gi,r,m2].join(Qr)}}function Ex(r){for(let t of Object.values(r))window.localStorage.removeItem(t)}function f2(r){let t=r.split(Qr);if(t.length<3)throw new Error(`Invalid key format: ${r}`);return t.slice(1,t.length-1).join(Qr)}function d2(r){return r.startsWith(Rr.URL_SCHEME)?r.slice(Rr.URL_SCHEME.length):r}var Rr=class{constructor(t){if(!D().getBool("IS_BROWSER")||typeof window>"u"||typeof window.localStorage>"u")throw new Error("The current environment does not support local storage.");if(this.LS=window.localStorage,t==null||!t)throw new Error("For local storage, modelPath must not be null, undefined or empty.");this.modelPath=t,this.keys=kx(this.modelPath)}async save(t){if(t.modelTopology instanceof ArrayBuffer)throw new Error("BrowserLocalStorage.save() does not support saving model topology in binary formats yet.");{let e=JSON.stringify(t.modelTopology),o=JSON.stringify(t.weightSpecs),n=Er(t),s=ge.join(t.weightData);try{this.LS.setItem(this.keys.info,JSON.stringify(n)),this.LS.setItem(this.keys.topology,e),this.LS.setItem(this.keys.weightSpecs,o),this.LS.setItem(this.keys.weightData,xx(s));let a={format:t.format,generatedBy:t.generatedBy,convertedBy:t.convertedBy,signature:t.signature!=null?t.signature:void 0,userDefinedMetadata:t.userDefinedMetadata!=null?t.userDefinedMetadata:void 0,modelInitializer:t.modelInitializer!=null?t.modelInitializer:void 0,initializerSignature:t.initializerSignature!=null?t.initializerSignature:void 0,trainingConfig:t.trainingConfig!=null?t.trainingConfig:void 0};return this.LS.setItem(this.keys.modelMetadata,JSON.stringify(a)),{modelArtifactsInfo:n}}catch{throw Ex(this.keys),new Error(`Failed to save model '${this.modelPath}' to local storage: size quota being exceeded is a possible cause of this failure: modelTopologyBytes=${n.modelTopologyBytes}, weightSpecsBytes=${n.weightSpecsBytes}, weightDataBytes=${n.weightDataBytes}.`)}}}async load(){let t=JSON.parse(this.LS.getItem(this.keys.info));if(t==null)throw new Error(`In local storage, there is no model with name '${this.modelPath}'`);if(t.modelTopologyType!=="JSON")throw new Error("BrowserLocalStorage does not support loading non-JSON model topology yet.");let e={},o=JSON.parse(this.LS.getItem(this.keys.topology));if(o==null)throw new Error(`In local storage, the topology of model '${this.modelPath}' is missing.`);e.modelTopology=o;let n=JSON.parse(this.LS.getItem(this.keys.weightSpecs));if(n==null)throw new Error(`In local storage, the weight specs of model '${this.modelPath}' are missing.`);e.weightSpecs=n;let s=this.LS.getItem(this.keys.modelMetadata);if(s!=null){let i=JSON.parse(s);e.format=i.format,e.generatedBy=i.generatedBy,e.convertedBy=i.convertedBy,i.signature!=null&&(e.signature=i.signature),i.userDefinedMetadata!=null&&(e.userDefinedMetadata=i.userDefinedMetadata),i.modelInitializer!=null&&(e.modelInitializer=i.modelInitializer),i.initializerSignature!=null&&(e.initializerSignature=i.initializerSignature),i.trainingConfig!=null&&(e.trainingConfig=i.trainingConfig)}let a=this.LS.getItem(this.keys.weightData);if(a==null)throw new Error(`In local storage, the binary weight values of model '${this.modelPath}' are missing.`);return e.weightData=yx(a),e}};Rr.URL_SCHEME="localstorage://";var $x=r=>D().getBool("IS_BROWSER")&&!Array.isArray(r)&&r.startsWith(Rr.URL_SCHEME)?h2(r.slice(Rr.URL_SCHEME.length)):null;ae.registerSaveRouter($x);ae.registerLoadRouter($x);function h2(r){return new Rr(r)}var Fl=class{constructor(){k(D().getBool("IS_BROWSER"),()=>"Current environment is not a web browser"),k(typeof window>"u"||typeof window.localStorage<"u",()=>"Current browser does not appear to support localStorage"),this.LS=window.localStorage}async listModels(){let t={},e=gi+Qr,o=Qr+vx;for(let n=0;n<this.LS.length;++n){let s=this.LS.key(n);if(s.startsWith(e)&&s.endsWith(o)){let a=f2(s);t[a]=JSON.parse(this.LS.getItem(s))}}return t}async removeModel(t){t=d2(t);let e=kx(t);if(this.LS.getItem(e.info)==null)throw new Error(`Cannot find model at path '${t}'`);let o=JSON.parse(this.LS.getItem(e.info));return Ex(e),o}};var xi="://",br=class r{constructor(){this.managers={}}static getInstance(){return r.instance==null&&(r.instance=new r),r.instance}static registerManager(t,e){k(t!=null,()=>"scheme must not be undefined or null."),t.endsWith(xi)&&(t=t.slice(0,t.indexOf(xi))),k(t.length>0,()=>"scheme must not be an empty string.");let o=r.getInstance();k(o.managers[t]==null,()=>`A model store manager is already registered for scheme '${t}'.`),o.managers[t]=e}static getManager(t){let e=r.getInstance().managers[t];if(e==null)throw new Error(`Cannot find model manager for scheme '${t}'`);return e}static getSchemes(){return Object.keys(r.getInstance().managers)}};function Ol(r){if(r.indexOf(xi)===-1)throw new Error(`The url string provided does not contain a scheme. Supported schemes are: ${br.getSchemes().join(",")}`);return{scheme:r.split(xi)[0],path:r.split(xi)[1]}}async function Rx(r,t,e=!1){k(r!==t,()=>`Old path and new path are the same: '${r}'`);let o=ae.getLoadHandlers(r);k(o.length>0,()=>`Copying failed because no load handler is found for source URL ${r}.`),k(o.length<2,()=>`Copying failed because more than one (${o.length}) load handlers for source URL ${r}.`);let n=o[0],s=ae.getSaveHandlers(t);k(s.length>0,()=>`Copying failed because no save handler is found for destination URL ${t}.`),k(s.length<2,()=>`Copying failed because more than one (${o.length}) save handlers for destination URL ${t}.`);let a=s[0],i=Ol(r).scheme,c=Ol(r).path,l=i===Ol(r).scheme,u=await n.load();e&&l&&await br.getManager(i).removeModel(c);let p=await a.save(u);return e&&!l&&await br.getManager(i).removeModel(c),p.modelArtifactsInfo}async function Ax(){let r=br.getSchemes(),t={};for(let e of r){let o=await br.getManager(e).listModels();for(let n in o){let s=e+xi+n;t[s]=o[n]}}return t}async function Dx(r){let t=Ol(r);return br.getManager(t.scheme).removeModel(t.path)}async function _x(r,t){return Rx(r,t,!1)}async function Fx(r,t){return Rx(r,t,!0)}var ad=class{constructor(){this.messageName="setTimeoutCustom",this.functionRefs=[],this.handledMessageCount=0,this.hasEventListener=!1}fetch(t,e){return fetch(t,e)}now(){return performance.now()}encode(t,e){if(e!=="utf-8"&&e!=="utf8")throw new Error(`Browser's encoder only supports utf-8, but got ${e}`);return this.textEncoder==null&&(this.textEncoder=new TextEncoder),this.textEncoder.encode(t)}decode(t,e){return new TextDecoder(e).decode(t)}setTimeoutCustom(t,e){if(typeof window>"u"||!D().getBool("USE_SETTIMEOUTCUSTOM")){setTimeout(t,e);return}this.functionRefs.push(t),setTimeout(()=>{window.postMessage({name:this.messageName,index:this.functionRefs.length-1},"*")},e),this.hasEventListener||(this.hasEventListener=!0,window.addEventListener("message",o=>{if(o.source===window&&o.data.name===this.messageName){o.stopPropagation();let n=this.functionRefs[o.data.index];n(),this.handledMessageCount++,this.handledMessageCount===this.functionRefs.length&&(this.functionRefs=[],this.handledMessageCount=0)}},!0))}isTypedArray(t){return Cl(t)}};if(D().get("IS_BROWSER")){D().setPlatform("browser",new ad);try{br.registerManager(Rr.URL_SCHEME,new Fl)}catch{}try{br.registerManager($r.URL_SCHEME,new _l)}catch{}}var g2={importFetch:()=>Ox()},id;var cd=class{constructor(){this.util=Px(),this.textEncoder=new this.util.TextEncoder}fetch(t,e){return D().global.fetch!=null?D().global.fetch(t,e):(id==null&&(id=g2.importFetch()),id(t,e))}now(){let t=process.hrtime();return t[0]*1e3+t[1]/1e6}encode(t,e){if(e!=="utf-8"&&e!=="utf8")throw new Error(`Node built-in encoder only supports utf-8, but got ${e}`);return this.textEncoder.encode(t)}decode(t,e){return t.length===0?"":new this.util.TextDecoder(e).decode(t)}isTypedArray(t){return this.util.types.isFloat32Array(t)||this.util.types.isInt32Array(t)||this.util.types.isUint8Array(t)||this.util.types.isUint8ClampedArray(t)}};D().get("IS_NODE")&&!D().get("IS_BROWSER")&&D().setPlatform("node",new cd);function rt(r,t="float32",e){return t=t||"float32",Vt(r),new It(r,t,e)}function x2(r,t){let e=S(r,"x","cast");if(!vf(t))throw new Error(`Failed to cast to unknown dtype ${t}`);if(t==="string"&&e.dtype!=="string"||t!=="string"&&e.dtype==="string")throw new Error("Only strings can be casted to strings");let o={x:e},n={dtype:t};return v.runKernel(go,o,n)}var kt=T({cast_:x2});function y2(r){let e={x:S(r,"x","clone","string_or_numeric")};return v.runKernel(xo,e)}var He=T({clone_:y2});function Pl(r,t=!1){console.log(r.toString(t))}Xf();var b2={buffer:rt,cast:kt,clone:He,print:Pl};ax(b2);function C2(r,t){let e=S(r,"a","add"),o=S(t,"b","add");[e,o]=ht(e,o);let n={a:e,b:o};return v.runKernel("Add",n)}var st=T({add_:C2});function S2(r,t){let e=S(r,"a","floorDiv"),o=S(t,"b","floorDiv");[e,o]=ht(e,o);let n={a:e,b:o};return v.runKernel(ln,n)}var Ll=T({floorDiv_:S2});function w2(r,t){let e=S(r,"a","div"),o=S(t,"b","div");if([e,o]=ht(e,o),e.dtype==="int32"&&o.dtype==="int32")return Ll(e,o);let n={a:e,b:o},s={};return v.runKernel(nn,n,s)}var St=T({div_:w2});function N2(r,t){let e=S(r,"a","mul"),o=S(t,"b","mul");[e,o]=ht(e,o);let n={a:e,b:o};return v.runKernel(Nn,n)}var q=T({mul_:N2});function T2(r){let t=S(r,"x","abs");if(t.dtype==="complex64"){let e={x:t};return v.runKernel(zs,e)}else{let e={x:t};return v.runKernel("Abs",e)}}var ue=T({abs_:T2});function I2(r){let e={x:S(r,"x","acos")};return v.runKernel(qo,e)}var Lx=T({acos_:I2});function v2(r){let e={x:S(r,"x","acosh")};return v.runKernel(jo,e)}var Bx=T({acosh_:v2});function k2(r){k(Array.isArray(r),()=>"The argument passed to tf.addN() must be a list of tensors"),k(r.length>=1,()=>`Must pass at least one tensor to tf.addN(), but got ${r.length}`);let t=r.map((n,s)=>S(n,`tensors${s}`,"addN")),e=t[0];t.forEach(n=>{if(n.dtype!==e.dtype)throw new Error("All tensors passed to tf.addN() must have the same dtype")}),t.forEach(n=>{if(!We(n.shape,e.shape))throw new Error("All tensors passed to tf.addN() must have the same shape")});let o=t;return v.runKernel(As,o)}var Vx=T({addN_:k2});function E2(r,t=null,e=!1){let n={x:S(r,"x","all","bool")},s={axis:t,keepDims:e};return v.runKernel("All",n,s)}var Mx=T({all_:E2});function $2(r,t=null,e=!1){let n={x:S(r,"x","any","bool")},s={axis:t,keepDims:e};return v.runKernel("Any",n,s)}var zx=T({any_:$2});function R2(r,t=0){let o={x:S(r,"x","argMax")},n={axis:t};return v.runKernel(Ds,o,n)}var Wx=T({argMax_:R2});function A2(r,t=0){let o={x:S(r,"x","argMin")},n={axis:t};return v.runKernel(_s,o,n)}var Gx=T({argMin_:A2});function D2(r){let e={x:S(r,"x","asin")};return v.runKernel(Xo,e)}var Ux=T({asin_:D2});function _2(r){let e={x:S(r,"x","asinh")};return v.runKernel(Yo,e)}var Hx=T({asinh_:_2});function F2(r){let e={x:S(r,"x","atan")};return v.runKernel(Zo,e)}var Kx=T({atan_:F2});function O2(r,t){let e=S(r,"a","atan2"),o=S(t,"b","atan2");[e,o]=ht(e,o);let n={a:e,b:o};return v.runKernel(Jo,n)}var qx=T({atan2_:O2});function P2(r){let e={x:S(r,"x","atanh")};return v.runKernel(Qo,e)}var jx=T({atanh_:P2});function L2(r,t,e,o,n="NHWC",s){let a=r[3],i=[...t,a],c=Yx(n);return Jn(r,i,e,s,o,null,null,c)}function ud(r,t,e,o,n,s,a="channelsLast"){let[i,c]=pc(t),l;if(a==="channelsLast")l=[i,c,r[3],r[3]];else if(a==="channelsFirst")l=[i,c,r[1],r[1]];else throw new Error(`Unknown dataFormat ${a}`);return Jn(r,l,e,o,n,s,!1,a)}function B2(r,t,e,o,n,s,a="NDHWC"){let[i,c,l]=ld(t),u,p;if(a==="NDHWC")p="channelsLast",u=[i,c,l,r[4],r[4]];else if(a==="NCDHW")p="channelsFirst",u=[i,c,l,r[1],r[1]];else throw new Error(`Unknown dataFormat ${a}`);return Xx(r,u,e,o,n,!1,p,s)}function Jn(r,t,e,o,n,s,a=!1,i="channelsLast"){let[c,l,u,p]=[-1,-1,-1,-1];if(i==="channelsLast")[c,l,u,p]=r;else if(i==="channelsFirst")[c,p,l,u]=r;else throw new Error(`Unknown dataFormat ${i}`);let[m,f,,d]=t,[g,h]=pc(e),[x,b]=pc(o),N=yi(m,x),w=yi(f,b),{padInfo:E,outHeight:$,outWidth:R}=z2(n,l,u,g,h,N,w,s,i),A=a?d*p:d,_;return i==="channelsFirst"?_=[c,A,$,R]:i==="channelsLast"&&(_=[c,$,R,A]),{batchSize:c,dataFormat:i,inHeight:l,inWidth:u,inChannels:p,outHeight:$,outWidth:R,outChannels:A,padInfo:E,strideHeight:g,strideWidth:h,filterHeight:m,filterWidth:f,effectiveFilterHeight:N,effectiveFilterWidth:w,dilationHeight:x,dilationWidth:b,inShape:r,outShape:_,filterShape:t}}function Xx(r,t,e,o,n,s=!1,a="channelsLast",i){let[c,l,u,p,m]=[-1,-1,-1,-1,-1];if(a==="channelsLast")[c,l,u,p,m]=r;else if(a==="channelsFirst")[c,m,l,u,p]=r;else throw new Error(`Unknown dataFormat ${a}`);let[f,d,g,,h]=t,[x,b,N]=ld(e),[w,E,$]=ld(o),R=yi(f,w),A=yi(d,E),_=yi(g,$),{padInfo:F,outDepth:O,outHeight:L,outWidth:B}=W2(n,l,u,p,x,b,N,R,A,_,i),M=s?h*m:h,V;return a==="channelsFirst"?V=[c,M,O,L,B]:a==="channelsLast"&&(V=[c,O,L,B,M]),{batchSize:c,dataFormat:a,inDepth:l,inHeight:u,inWidth:p,inChannels:m,outDepth:O,outHeight:L,outWidth:B,outChannels:M,padInfo:F,strideDepth:x,strideHeight:b,strideWidth:N,filterDepth:f,filterHeight:d,filterWidth:g,effectiveFilterDepth:R,effectiveFilterHeight:A,effectiveFilterWidth:_,dilationDepth:w,dilationHeight:E,dilationWidth:$,inShape:r,outShape:V,filterShape:t}}function V2(r,t,e,o,n){o==null&&(o=pd(r,t,e));let s=r[0],a=r[1],i=mc((s-t+2*o)/e+1,n),c=mc((a-t+2*o)/e+1,n);return[i,c]}function M2(r,t,e,o,n,s){n==null&&(n=pd(r,t[0],o[0]));let a=[0,0,0,e];for(let i=0;i<3;i++)r[i]+2*n>=t[i]&&(a[i]=mc((r[i]-t[i]+2*n)/o[i]+1,s));return a}function pd(r,t,e,o=1){let n=yi(t,o);return Math.floor((r[0]*(e-1)-e+n)/2)}function pc(r){return typeof r=="number"?[r,r,r]:r.length===2?[r[0],r[1],1]:r}function ld(r){return typeof r=="number"?[r,r,r]:r}function yi(r,t){return t<=1?r:r+(r-1)*(t-1)}function z2(r,t,e,o,n,s,a,i,c){let l,u,p;if(typeof r=="number"){l={top:r,bottom:r,left:r,right:r,type:r===0?"VALID":"NUMBER"};let f=V2([t,e],s,o,r,i);u=f[0],p=f[1]}else if(r==="same"){u=Math.ceil(t/o),p=Math.ceil(e/n);let m=Math.max(0,(u-1)*o+s-t),f=Math.max(0,(p-1)*n+a-e),d=Math.floor(m/2),g=m-d,h=Math.floor(f/2),x=f-h;l={top:d,bottom:g,left:h,right:x,type:"SAME"}}else if(r==="valid")l={top:0,bottom:0,left:0,right:0,type:"VALID"},u=Math.ceil((t-s+1)/o),p=Math.ceil((e-a+1)/n);else if(typeof r=="object"){let m=c==="channelsLast"?r[1][0]:r[2][0],f=c==="channelsLast"?r[1][1]:r[2][1],d=c==="channelsLast"?r[2][0]:r[3][0],g=c==="channelsLast"?r[2][1]:r[3][1];l={top:m,bottom:f,left:d,right:g,type:m===0&&f===0&&d===0&&g===0?"VALID":"EXPLICIT"},u=mc((t-s+m+f)/o+1,i),p=mc((e-a+d+g)/n+1,i)}else throw Error(`Unknown padding parameter: ${r}`);return{padInfo:l,outHeight:u,outWidth:p}}function W2(r,t,e,o,n,s,a,i,c,l,u){let p,m,f,d;if(r==="valid"&&(r=0),typeof r=="number"){p={top:r,bottom:r,left:r,right:r,front:r,back:r,type:r===0?"VALID":"NUMBER"};let h=M2([t,e,o,1],[i,c,l],1,[n,s,a],r,u);m=h[0],f=h[1],d=h[2]}else if(r==="same"){m=Math.ceil(t/n),f=Math.ceil(e/s),d=Math.ceil(o/a);let g=(m-1)*n+i-t,h=(f-1)*s+c-e,x=(d-1)*a+l-o,b=Math.floor(g/2),N=g-b,w=Math.floor(h/2),E=h-w,$=Math.floor(x/2),R=x-$;p={top:w,bottom:E,left:$,right:R,front:b,back:N,type:"SAME"}}else throw Error(`Unknown padding parameter: ${r}`);return{padInfo:p,outDepth:m,outHeight:f,outWidth:d}}function mc(r,t){if(!t)return Math.trunc(r);switch(t){case"round":return Math.round(r);case"ceil":return Math.ceil(r);case"floor":return Math.floor(r);default:throw new Error(`Unknown roundingMode ${t}`)}}function Qn(r){let[t,e,o]=pc(r);return t===1&&e===1&&o===1}function Ne(r,t){return Qn(r)||Qn(t)}function Ar(r){return pc(r).every(t=>t>0)}function Yx(r){if(r==="NHWC")return"channelsLast";if(r==="NCHW")return"channelsFirst";throw new Error(`Unknown dataFormat ${r}`)}function ee(r,t,e){if(e!=null){if(typeof t=="string")throw Error(`Error in ${r}: pad must be an integer when using dimRoundingMode ${e} but got pad ${t}.`);if(typeof t=="number")k(jr(t),()=>`Error in ${r}: pad must be an integer when using dimRoundingMode ${e} but got pad ${t}.`);else if(typeof t=="object")t.forEach(o=>{o.forEach(n=>{k(jr(n),()=>`Error in ${r}: pad must be an integer when using dimRoundingMode ${e} but got pad ${n}.`)})});else throw Error(`Error in ${r}: Unknown padding parameter: ${t}`)}}function G2(r,t){let o={x:S(r,"x","reshape","string_or_numeric")},n={shape:t};return v.runKernel(Oa,o,n)}var P=T({reshape_:G2});function U2(r,t,e,o,n){let s=S(r,"x","avgPool","float32"),a=1;k(Ne(e,a),()=>`Error in avgPool: Either strides or dilations must be 1. Got strides ${e} and dilations '${a}'`);let i=s,c=!1;s.rank===3&&(c=!0,i=P(s,[1,s.shape[0],s.shape[1],s.shape[2]])),k(i.rank===4,()=>`Error in avgPool: x must be rank 4 but got rank ${i.rank}.`),ee("avgPool",o,n);let l={x:i},u={filterSize:t,strides:e,pad:o,dimRoundingMode:n},p=v.runKernel(Fs,l,u);return p=kt(p,s.dtype),c?P(p,[p.shape[1],p.shape[2],p.shape[3]]):p}var Ml=T({avgPool_:U2});function H2(r,t,e,o,n,s="NDHWC"){let a=S(r,"x","avgPool3d","float32"),i=a,c=!1;a.rank===4&&(c=!0,i=P(a,[1,a.shape[0],a.shape[1],a.shape[2],a.shape[3]])),k(i.rank===5,()=>`Error in avgPool3d: x must be rank 5 but got rank ${i.rank}.`),k(s==="NDHWC",()=>`Error in avgPool3d: Only NDHWC is currently supported, but got dataFormat of ${s}`),k(typeof e=="number"&&e>0||Array.isArray(e)&&e[0]>0&&e[1]>0&&e[2]>0,()=>`Error in avgPool3d: Stride must be > 0, but got '${e}'`),ee("avgPool3d",o,n);let l={x:i},u={filterSize:t,strides:e,pad:o,dimRoundingMode:n,dataFormat:s},p=v.runKernel(Os,l,u);return p=kt(p,i.dtype),c?P(p,[p.shape[1],p.shape[2],p.shape[3],p.shape[4]]):p}var Zx=T({avgPool3d_:H2});function K2(r,t=0){k(r.length>=1,()=>"Pass at least one tensor to concat");let e=Yn(r,"tensors","concat","string_or_numeric");if(e[0].dtype==="complex64"&&e.forEach(s=>{if(s.dtype!=="complex64")throw new Error(`Cannot concatenate complex64 tensors with a tensor
          with dtype ${s.dtype}. `)}),e.length===1)return He(e[0]);let o=e,n={axis:t};return v.runKernel(Ws,o,n)}var Ot=T({concat_:K2});function q2(r,t,e=!1,o=!1){let n=S(r,"a","matMul"),s=S(t,"b","matMul");[n,s]=ht(n,s);let a={a:n,b:s},i={transposeA:e,transposeB:o};return v.runKernel(Ps,a,i)}var Et=T({matMul_:q2});function j2(r){let e={x:S(r,"x","sigmoid","float32")};return v.runKernel(_n,e)}var _r=T({sigmoid_:j2});function X2(r,t,e){let o=S(r,"x","slice","string_or_numeric");if(o.rank===0)throw new Error("Slicing scalar is not possible");let n={x:o},s={begin:t,size:e};return v.runKernel(Ga,n,s)}var wt=T({slice_:X2});function Y2(r){let e={x:S(r,"x","tanh","float32")};return v.runKernel(Bn,e)}var fc=T({tanh_:Y2});function Z2(r,t,e,o,n,s){let a=S(r,"forgetBias","basicLSTMCell"),i=S(t,"lstmKernel","basicLSTMCell"),c=S(e,"lstmBias","basicLSTMCell"),l=S(o,"data","basicLSTMCell"),u=S(n,"c","basicLSTMCell"),p=S(s,"h","basicLSTMCell"),m=Ot([l,p],1),f=Et(m,i),d=st(f,c),g=d.shape[0],h=d.shape[1]/4,x=[g,h],b=wt(d,[0,0],x),N=wt(d,[0,h],x),w=wt(d,[0,h*2],x),E=wt(d,[0,h*3],x),$=st(q(_r(b),fc(N)),q(u,_r(st(a,w)))),R=q(fc($),_r(E));return[$,R]}var Qx=T({basicLSTMCell_:Z2});function Q2(r,t,e){let o=S(r,"x","batchToSpaceND"),n=t.reduce((i,c)=>i*c);k(o.rank>=1+t.length,()=>`input rank is ${o.rank} but should be > than blockShape.length ${t.length}`),k(e.length===t.length,()=>`crops.length is ${e.length} but should be equal to blockShape.length  ${t.length}`),k(o.shape[0]%n===0,()=>`input tensor batch is ${o.shape[0]} but is not divisible by the product of the elements of blockShape ${t.join(" * ")} === ${n}`);let s={x:o},a={blockShape:t,crops:e};return v.runKernel(Ls,s,a)}var zl=T({batchToSpaceND_:Q2});function Jx(r){let t;return r.rank===0||r.rank===1?t=P(r,[1,1,1,r.size]):r.rank===2?t=P(r,[1,1,r.shape[0],r.shape[1]]):r.rank===3?t=P(r,[1,r.shape[0],r.shape[1],r.shape[2]]):t=r,t}function J2(r,t,e,o,n,s){s==null&&(s=.001);let a=S(r,"x","batchNorm"),i=S(t,"mean","batchNorm"),c=S(e,"variance","batchNorm"),l;n!=null&&(l=S(n,"scale","batchNorm"));let u;o!=null&&(u=S(o,"offset","batchNorm")),k(i.rank===c.rank,()=>"Batch normalization gradient requires mean and variance to have equal ranks."),k(u==null||i.rank===u.rank,()=>"Batch normalization gradient requires mean and offset to have equal ranks."),k(l==null||i.rank===l.rank,()=>"Batch normalization gradient requires mean and scale to have equal ranks.");let m={x:Jx(a),scale:l,offset:u,mean:i,variance:c},f={varianceEpsilon:s},d=v.runKernel(ca,m,f);return P(d,a.shape)}var Io=T({batchNorm_:J2});function tR(r,t,e,o,n,s){let a=S(r,"x","batchNorm"),i=S(t,"mean","batchNorm"),c=S(e,"variance","batchNorm"),l;n!=null&&(l=S(n,"scale","batchNorm"));let u;return o!=null&&(u=S(o,"offset","batchNorm")),k(a.rank===2,()=>`Error in batchNorm2D: x must be rank 2 but got rank ${a.rank}.`),k(i.rank===2||i.rank===1,()=>`Error in batchNorm2D: mean must be rank 2 or rank 1 but got rank ${i.rank}.`),k(c.rank===2||c.rank===1,()=>`Error in batchNorm2D: variance must be rank 2 or rank 1 but got rank ${c.rank}.`),l!=null&&k(l.rank===2||l.rank===1,()=>`Error in batchNorm2D: scale must be rank 2 or rank 1 but got rank ${l.rank}.`),u!=null&&k(u.rank===2||u.rank===1,()=>`Error in batchNorm2D: offset must be rank 2 or rank 1 but got rank ${u.rank}.`),Io(a,i,c,u,l,s)}var ty=T({batchNorm2d_:tR});function eR(r,t,e,o,n,s){let a=S(r,"x","batchNorm"),i=S(t,"mean","batchNorm"),c=S(e,"variance","batchNorm"),l;n!=null&&(l=S(n,"scale","batchNorm"));let u;return o!=null&&(u=S(o,"offset","batchNorm")),k(a.rank===3,()=>`Error in batchNorm3D: x must be rank 3 but got rank ${a.rank}.`),k(i.rank===3||i.rank===1,()=>`Error in batchNorm3D: mean must be rank 3 or rank 1 but got rank ${i.rank}.`),k(c.rank===3||c.rank===1,()=>`Error in batchNorm3D: variance must be rank 3 or rank 1 but got rank ${c.rank}.`),l!=null&&k(l.rank===3||l.rank===1,()=>`Error in batchNorm3D: scale must be rank 3 or rank 1 but got rank ${l.rank}.`),u!=null&&k(u.rank===3||u.rank===1,()=>`Error in batchNorm3D: offset must be rank 3 or rank 1 but got rank ${u.rank}.`),Io(a,i,c,u,l,s)}var ey=T({batchNorm3d_:eR});function rR(r,t,e,o,n,s){let a=S(r,"x","batchNorm"),i=S(t,"mean","batchNorm"),c=S(e,"variance","batchNorm"),l;n!=null&&(l=S(n,"scale","batchNorm"));let u;return o!=null&&(u=S(o,"offset","batchNorm")),k(a.rank===4,()=>`Error in batchNorm4D: x must be rank 4 but got rank ${a.rank}.`),k(i.rank===4||i.rank===1,()=>`Error in batchNorm4D: mean must be rank 4 or rank 1 but got rank ${i.rank}.`),k(c.rank===4||c.rank===1,()=>`Error in batchNorm4D: variance must be rank 4 or rank 1 but got rank ${c.rank}.`),l!=null&&k(l.rank===4||l.rank===1,()=>`Error in batchNorm4D: scale must be rank 4 or rank 1 but got rank ${l.rank}.`),u!=null&&k(u.rank===4||u.rank===1,()=>`Error in batchNorm4D: offset must be rank 4 or rank 1 but got rank ${u.rank}.`),Io(a,i,c,u,l,s)}var ry=T({batchNorm4d_:rR});function oR(r,t,e){let o=S(r,"x","bincount"),n=S(t,"weights","bincount");k(o.dtype==="int32",()=>`Error in bincount: input dtype must be int32, but got ${o.dtype}`),k(e>=0,()=>`size must be non-negative, but got ${e}.`),k(n.size===o.size||n.size===0,()=>`Error in bincount: weights must have the same size as input or0-length, but got input shape: ${o.shape}, weights shape: ${n.shape}.`);let s={x:o,weights:n},a={size:e};return v.runKernel(Bs,s,a)}var Wl=T({bincount_:oR});function nR(r,t){let e=S(r,"x","bitwiseAnd"),o=S(t,"y","bitwiseAnd");if(!We(e.shape,o.shape))throw new Error(`BitwiseAnd: Tensors must have the same shape. x: ${e.shape}, y: ${o.shape}`);if(e.dtype!=="int32"||o.dtype!=="int32")throw new Error(`BitwiseAnd: Only supports 'int32' values in tensor, found type of x: ${e.dtype} and type of y: ${o.dtype}`);let n={a:e,b:o};return v.runKernel(tn,n)}var oy=T({bitwiseAnd_:nR});function sR(r,t){let e=S(r,"s0","broadcastArgs","int32"),o=S(t,"s1","broadcastArgs","int32");if(e.rank!==1)throw new Error(`broadcastArgs(): first input must be a vector (rank=1). Has rank ${e.rank}`);if(o.rank!==1)throw new Error(`broadcastArgs(): second input must be a vector (rank=1). Has rank ${o.rank}`);let n={s0:e,s1:o};return v.runKernel(Vs,n)}var ny=T({broadcastArgs_:sR});function aR(r,t){let e=S(r,"broadcastTo","x"),o=e.shape;if(Vt(t),t.length<e.rank)throw new Error(`broadcastTo(): shape.length=${t.length} < input.rank=${e.rank}.`);if(t.length>e.rank){let l=e.shape.slice();for(;l.length<t.length;)l.unshift(1);e=P(e,l)}let n=e.shape,s=Array.from(t);for(let l=t.length-1;l>=0;l--)if(n[l]===t[l])s[l]=1;else if(e.shape[l]!==1)throw new Error(`broadcastTo(): [${o}] cannot be broadcast to [${t}].`);if(s.map((l,u)=>l>1?u:-1).filter(l=>l>=0).length===0)return He(e);let i={x:e},c={reps:s};return v.runKernel(yo,i,c)}var vo=T({broadcastTo_:aR});function iR(r){let e={x:S(r,"x","ceil","float32")};return v.runKernel(en,e)}var sy=T({ceil_:iR});function Fr(r,t,e){Vt(r),e=e||ho(t);let o={shape:r,value:t,dtype:e};return v.runKernel(aa,{},o)}function cR(r,t,e){let o=S(r,"x","clipByValue");if(k(t<=e,()=>`Error in clip: min (${t}) must be less than or equal to max (${e}).`),t===e)return Fr(o.shape,t,o.dtype);let n={x:o},s={clipValueMin:t,clipValueMax:e};return v.runKernel(rn,n,s)}var ay=T({clipByValue_:cR});function lR(r){return Ot(r,0)}var iy=T({concat1d_:lR});function uR(r,t){return Ot(r,t)}var cy=T({concat2d_:uR});function pR(r,t){return Ot(r,t)}var ly=T({concat3d_:pR});function mR(r,t){return Ot(r,t)}var uy=T({concat4d_:mR});function fR(r,t,e,o,n="NHWC",s=[1,1],a){let i=S(r,"x","conv2d","float32"),c=S(t,"filter","conv2d","float32"),l=i,u=!1;i.rank===3&&(u=!0,l=P(i,[1,i.shape[0],i.shape[1],i.shape[2]])),k(l.rank===4,()=>`Error in conv2d: input must be rank 4, but got rank ${l.rank}.`),k(c.rank===4,()=>`Error in conv2d: filter must be rank 4, but got rank ${c.rank}.`),ee("conv2d",o,a);let p=n==="NHWC"?l.shape[3]:l.shape[1];k(p===c.shape[2],()=>`Error in conv2d: depth of input (${p}) must match input depth for filter ${c.shape[2]}.`),k(Ne(e,s),()=>`Error in conv2D: Either strides or dilations must be 1. Got strides ${e} and dilations '${s}'`),k(Ar(s),()=>"Error in conv2D: Dilated rates should be larger than 0."),k(Ar(e),()=>"Error in conv2D: Strides should be larger than 0.");let m={x:l,filter:c},f={strides:e,pad:o,dataFormat:n,dilations:s,dimRoundingMode:a},d=v.runKernel(Gs,m,f);return u?P(d,[d.shape[1],d.shape[2],d.shape[3]]):d}var ko=T({conv2d_:fR});function dR(r,t,e,o,n="NWC",s=1,a){let i=S(r,"x","conv1d"),c=S(t,"filter","conv1d"),l=i,u=!1;i.rank===2&&(u=!0,l=P(i,[1,i.shape[0],i.shape[1]])),k(l.rank===3,()=>`Error in conv1d: input must be rank 3, but got rank ${l.rank}.`),k(c.rank===3,()=>`Error in conv1d: filter must be rank 3, but got rank ${c.rank}.`),ee("conv1d",o,a),k(l.shape[2]===c.shape[1],()=>`Error in conv1d: depth of input (${l.shape[2]}) must match input depth for filter ${c.shape[1]}.`),k(Ne(e,s),()=>`Error in conv1D: Either stride or dilation must be 1. Got stride ${e} and dilation '${s}'`),k(Ar(s),()=>"Error in conv1D: Dilated rates should be larger than 0."),k(Ar(e),()=>"Error in conv1D: Stride should be larger than 0."),k(n==="NWC",()=>`Error in conv1d: got dataFormat of ${n} but only NWC is currently supported.`);let p=P(c,[1,c.shape[0],c.shape[1],c.shape[2]]),m=P(l,[l.shape[0],1,l.shape[1],l.shape[2]]),h=ko(m,p,[1,e],o,"NHWC",[1,s],a);return u?P(h,[h.shape[2],h.shape[3]]):P(h,[h.shape[0],h.shape[2],h.shape[3]])}var py=T({conv1d_:dR});function hR(r,t,e,o,n,s="NHWC",a){k(r.length===t.rank,()=>`Length of inShape (${r.length}) and rank of dy (${t.rank}) must match`);let i=r,c=t,l=!1;t.rank===3&&(l=!0,c=P(t,[1,t.shape[0],t.shape[1],t.shape[2]]),i=[1,r[0],r[1],r[2]]),k(i.length===4,()=>`Error in conv2dDerInput: inShape must be length 4, but got length ${i.length}.`),k(c.rank===4,()=>`Error in conv2dDerInput: dy must be rank 4, but got rank ${c.rank}`),k(e.rank===4,()=>`Error in conv2dDerInput: filter must be rank 4, but got rank ${e.rank}`);let u=s==="NHWC"?i[3]:i[1],p=s==="NHWC"?c.shape[3]:c.shape[1];k(u===e.shape[2],()=>`Error in conv2dDerInput: depth of input (${u}) must match input depth for filter ${e.shape[2]}.`),k(p===e.shape[3],()=>`Error in conv2dDerInput: depth of output (${p}) must match output depth for filter ${e.shape[3]}.`),ee("conv2dDerInput",n,a);let m={dy:c,filter:e},f={strides:o,pad:n,dataFormat:s,dimRoundingMode:a,inputShape:i},d=v.runKernel(Hs,m,f);return l?P(d,[d.shape[1],d.shape[2],d.shape[3]]):d}var Gl=T({conv2DBackpropInput_:hR});function gR(r,t,e,o,n,s){let a=S(r,"x","conv2dTranspose"),i=S(t,"filter","conv2dTranspose");return Gl(e,a,i,o,n,"NHWC",s)}var my=T({conv2dTranspose_:gR});function xR(r,t,e,o,n="NDHWC",s=[1,1,1]){let a=S(r,"x","conv3d"),i=S(t,"filter","conv3d"),c=a,l=!1;a.rank===4&&(l=!0,c=P(a,[1,a.shape[0],a.shape[1],a.shape[2],a.shape[3]])),k(c.rank===5,()=>`Error in conv3d: input must be rank 5, but got rank ${c.rank}.`),k(i.rank===5,()=>`Error in conv3d: filter must be rank 5, but got rank ${i.rank}.`),k(c.shape[4]===i.shape[3],()=>`Error in conv3d: depth of input (${c.shape[4]}) must match input depth for filter ${i.shape[3]}.`),k(Ne(e,s),()=>`Error in conv3D: Either strides or dilations must be 1. Got strides ${e} and dilations '${s}'`),k(n==="NDHWC",()=>`Error in conv3d: got dataFormat of ${n} but only NDHWC is currently supported.`),k(Ar(s),()=>"Error in conv3D: Dilated rates should be larger than 0."),k(Ar(e),()=>"Error in conv3D: Strides should be larger than 0.");let u={x:c,filter:i},p={strides:e,pad:o,dataFormat:n,dilations:s},m=v.runKernel(Ks,u,p);return l?P(m,[m.shape[1],m.shape[2],m.shape[3],m.shape[4]]):m}var fy=T({conv3d_:xR});function yR(r,t,e,o,n){k(r.length===t.rank,()=>`Length of inShape (${r.length}) and rank of dy (${t.rank}) must match`);let s=r,a=t,i=!1;t.rank===4&&(i=!0,a=P(t,[1,t.shape[0],t.shape[1],t.shape[2],t.shape[3]]),s=[1,r[0],r[1],r[2],r[3]]);let c=s[4],l=a.shape[4];k(s.length===5,()=>`Error in conv3dDerInput: inShape must be length 5, but got length ${s.length}.`),k(a.rank===5,()=>`Error in conv3dDerInput: dy must be rank 5, but got rank ${a.rank}`),k(e.rank===5,()=>`Error in conv3dDerInput: filter must be rank 5, but got rank ${e.rank}`),k(c===e.shape[3],()=>`Error in conv3dDerInput: depth of input (${c}) must match input depth for filter ${e.shape[3]}.`),k(l===e.shape[4],()=>`Error in conv3dDerInput: depth of output (${l}) must match output depth for filter ${e.shape[4]}.`);let u={dy:a,filter:e},p={pad:n,strides:o,inputShape:s},m=v.runKernel(qs,u,p);return i?P(m,[m.shape[1],m.shape[2],m.shape[3],m.shape[4]]):m}var dy=T({conv3DBackpropInput_:yR});function bR(r,t,e,o,n){let s=S(r,"x","conv3dTranspose"),a=S(t,"filter","conv3dTranspose");return dy(e,s,a,o,n)}var hy=T({conv3dTranspose_:bR});function CR(r){let e={x:S(r,"x","cos","float32")};return v.runKernel("Cos",e)}var gy=T({cos_:CR});function SR(r){let e={x:S(r,"x","cosh","float32")};return v.runKernel(on,e)}var xy=T({cosh_:SR});function wR(r,t=0,e=!1,o=!1){let s={x:S(r,"x","cumprod")},a={axis:t,exclusive:e,reverse:o};return v.runKernel(js,s,a)}var yy=T({cumprod_:wR});function NR(r,t=0,e=!1,o=!1){let s={x:S(r,"x","cumsum")},a={axis:t,exclusive:e,reverse:o};return v.runKernel(Xs,s,a)}var by=T({cumsum_:NR});function TR(r,t,e,o=!1){let n=S(r,"x","denseBincount"),s=S(t,"weights","denseBincount");k(n.dtype==="int32",()=>`Error in denseBincount: input dtype must be int32, but got ${n.dtype}`),k(n.rank<=2,()=>`Error in denseBincount: input must be at most rank 2, but got rank ${n.rank}.`),k(e>=0,()=>`size must be non-negative, but got ${e}.`),k(s.size===n.size||s.size===0,()=>`Error in denseBincount: weights must have the same shape as x or 0-length, but got x shape: ${n.shape}, weights shape: ${s.shape}.`);let a={x:n,weights:s},i={size:e,binaryOutput:o};return v.runKernel(Zs,a,i)}var Cy=T({denseBincount_:TR});function IR(r,t,e="NHWC"){let o=S(r,"x","depthToSpace","float32"),n=e==="NHWC"?o.shape[1]:o.shape[2],s=e==="NHWC"?o.shape[2]:o.shape[3],a=e==="NHWC"?o.shape[3]:o.shape[1];k(t>1,()=>`blockSize should be > 1 for depthToSpace, but was: ${t}`),k(n*t>=0,()=>`Negative dimension size caused by overflow when multiplying
    ${n} and ${t}  for depthToSpace with input shape
    ${o.shape}`),k(s*t>=0,()=>`Negative dimension size caused by overflow when multiplying
    ${s} and ${t} for depthToSpace with input shape
        ${o.shape}`),k(a%(t*t)===0,()=>`Dimension size must be evenly divisible by ${t*t} but is ${a} for depthToSpace with input shape ${o.shape}`);let i={x:o},c={blockSize:t,dataFormat:e};return v.runKernel(Qs,i,c)}var Sy=T({depthToSpace_:IR});function vR(r,t,e,o,n="NHWC",s=[1,1],a){let i=S(r,"x","depthwiseConv2d","float32"),c=S(t,"filter","depthwiseConv2d","float32"),l=i,u=!1;i.rank===3&&(u=!0,l=P(i,[1,i.shape[0],i.shape[1],i.shape[2]])),k(l.rank===4,()=>`Error in depthwiseConv2d: input must be rank 4, but got rank ${l.rank}.`),k(c.rank===4,()=>`Error in depthwiseConv2d: filter must be rank 4, but got rank ${c.rank}.`);let p=n==="NHWC"?l.shape[3]:l.shape[1];k(p===c.shape[2],()=>`Error in depthwiseConv2d: number of input channels (${p}) must match the inChannels dimension in filter ${c.shape[2]}.`),ee("depthwiseConv2d",o,a);let m={x:l,filter:c},f={strides:e,pad:o,dataFormat:n,dilations:s,dimRoundingMode:a},d=v.runKernel(Js,m,f);return u?P(d,[d.shape[1],d.shape[2],d.shape[3]]):d}var bi=T({depthwiseConv2d_:vR});function kR(r){let e={x:S(r,"x","diag")};return v.runKernel(ra,e)}var wy=T({diag_:kR});function ER(r,t,e,o,n=[1,1],s="NHWC"){let a=S(r,"x","dilation2d"),i=S(t,"filter","dilation2d");k(a.rank===3||a.rank===4,()=>`Error in dilation2d: input must be rank 3 or 4, but got rank ${a.rank}.`),k(i.rank===3,()=>`Error in dilation2d: filter must be rank 3, but got rank ${i.rank}.`),k(s==="NHWC",()=>`Error in dilation2d: Only NHWC is currently supported, but got dataFormat of ${s}`);let c=a,l=!1;a.rank===3&&(c=P(a,[1,a.shape[0],a.shape[1],a.shape[2]]),l=!0),k(c.shape[3]===i.shape[2],()=>`Error in dilation2d:  input and filter must have the same depth: ${c.shape[3]} vs ${i.shape[2]}`);let u={x:c,filter:i},p={strides:e,pad:o,dilations:n},m=v.runKernel(oa,u,p);return l?P(m,[m.shape[1],m.shape[2],m.shape[3]]):m}var Ny=T({dilation2d_:ER});var Or={};_t(Or,{assertAndGetBroadcastShape:()=>vt,getBroadcastDims:()=>Ty,getReductionAxes:()=>Ul});function Ty(r,t){let e=r.length,o=[];for(let n=0;n<e;n++){let s=e-1-n,a=r[s]||1;(t[t.length-1-n]||1)>1&&a===1&&o.unshift(s)}return o}function Ul(r,t){let e=[];for(let o=0;o<t.length;o++){let n=r[r.length-o-1],s=t.length-o-1,a=t[s];(n==null||n===1&&a>1)&&e.unshift(s)}return e}function vt(r,t){let e=Math.max(r.length,t.length),o=new Array(e);for(let n=0;n<e;n++){let s=r[r.length-n-1];s==null&&(s=1);let a=t[t.length-n-1];if(a==null&&(a=1),s===1)o[e-n-1]=a;else if(a===1)o[e-n-1]=s;else if(s!==a){let i=`Operands could not be broadcast together with shapes ${r} and ${t}.`;throw Error(i)}else o[e-n-1]=s}return o}function $R(r,t){let e=S(r,"a","equal","string_or_numeric"),o=S(t,"b","equal","string_or_numeric");[e,o]=ht(e,o),vt(e.shape,o.shape);let n={a:e,b:o};return v.runKernel(sn,n)}var Hl=T({equal_:$R});function RR(r,t,e){let o=S(t,"a","where"),n=S(e,"b","where"),s=S(r,"condition","where","bool"),a=vt(vt(s.shape,o.shape),n.shape),i=vo(s,a),c=vo(o,a),l=vo(n,a),u={condition:i,t:c,e:l};return v.runKernel(Wa,u)}var Je=T({where_:RR});function AR(r){let e={x:S(r,"x","zerosLike")};return v.runKernel(ii,e)}var ne=T({zerosLike_:AR});function DR(r,t){let e=S(r,"a","div"),o=S(t,"b","div");[e,o]=ht(e,o);let n=St(e,o),s=ne(n),a=Hl(o,s);return Je(a,s,n)}var Iy=T({divNoNan_:DR});function _R(r,t){let e=S(r,"t1","dot"),o=S(t,"t2","dot");k((e.rank===1||e.rank===2)&&(o.rank===1||o.rank===2),()=>`Error in dot: inputs must all be rank 1 or 2, but got ranks ${e.rank} and ${o.rank}.`);let n=e.rank===1?e.size:e.shape[1],s=o.rank===1?o.size:o.shape[0];if(k(n===s,()=>`Error in dot: inner dimensions of inputs must match, but got ${n} and ${s}.`),e.rank===1&&o.rank===1){let a=P(e,[1,-1]),i=P(o,[-1,1]),c=Et(a,i);return P(c,[])}else if(e.rank===1&&o.rank===2){let a=P(e,[1,-1]),i=P(o,[o.shape[0],o.shape[1]]),c=Et(a,i);return P(c,[c.size])}else if(e.rank===2&&o.rank===1){let a=P(o,[-1,1]),i=Et(e,a);return P(i,[i.size])}else{let a=P(o,[o.shape[0],o.shape[1]]);return Et(e,a)}}var vy=T({dot_:_R});function FR(r,...t){let e=t.map((n,s)=>S(n,`tensors${s}`,"einsum")),o={equation:r};return v.runKernel(na,e,o)}var Eo=T({einsum_:FR});function OR(r){let e={x:S(r,"x","elu","float32")};return v.runKernel("Elu",e)}var Kl=T({elu_:OR});function PR(r,t){let e=S(r,"x","ensureShape","string_or_numeric");if(!wf(e.shape,t))throw new Error(`EnsureShape: Shape of tensor ${e.shape} is not compatible with expected shape ${t}`);return r}var ky=T({ensureShape_:PR});function LR(r){let t=S(r,"x","erf");k(t.dtype==="int32"||t.dtype==="float32",()=>"Input dtype must be `int32` or `float32`."),t.dtype==="int32"&&(t=kt(t,"float32"));let e={x:t};return v.runKernel("Erf",e)}var Ey=T({erf_:LR});function md(r,t){for(let e=0;e<r.length;++e)if(r[r.length-e-1]!==t-1-e)return!1;return!0}function $y(r,t,e){let o=r.length+t.length,n=[],s=0,a=0;for(let i=0;i<o;i++)e.indexOf(i)===-1?n.push(r[s++]):n.push(t[a++]);return n}function BR(r,t){let e=[],o=r.length;for(let s=0;s<o;s++)t.indexOf(s)===-1&&e.push(r[s]);let n=t.map(s=>r[s]);return[e,n]}function Jr(r,t){let e=t.map(o=>1);return $y(r,e,t)}function VR(r,t,e){k(md(t,e),()=>`${r} supports only inner-most axes for now. Got axes ${t} and rank-${e} input.`)}function MR(r,t){if(md(r,t))return null;let e=[];for(let o=0;o<t;++o)r.indexOf(o)===-1&&e.push(o);return r.forEach(o=>e.push(o)),e}function zR(r){return r.map((t,e)=>[e,t]).sort((t,e)=>t[1]-e[1]).map(t=>t[0])}function WR(r,t){let e=[];for(let o=t-r;o<t;++o)e.push(o);return e}function UR(r,t=null,e=!1){let n={x:S(r,"x","max")},s={reductionIndices:t,keepDims:e};return v.runKernel("Max",n,s)}var Pr=T({max_:UR});function HR(r,t=null,e=!1){let n={x:S(r,"x","min")},s={axis:t,keepDims:e};return v.runKernel("Min",n,s)}var xc=T({min_:HR});function KR(r,t){let e=S(r,"base","pow"),o=S(t,"exp","pow");[e,o]=ht(e,o);let n={a:e,b:o};return v.runKernel("Pow",n)}var to=T({pow_:KR});function ct(r,t){if((we(r)&&t!=="string"||Array.isArray(r))&&t!=="complex64")throw new Error("Error creating a new Scalar: value must be a primitive (number|boolean|string)");if(t==="string"&&we(r)&&!(r instanceof Uint8Array))throw new Error("When making a scalar from encoded string, the value must be `Uint8Array`.");return Ie(r,[],[],t)}function qR(r){let e={x:S(r,"x","sqrt","float32")};return v.runKernel(On,e)}var _e=T({sqrt_:qR});function jR(r){let t=S(r,"x","square"),e={};return v.runKernel("Square",{x:t},e)}var pe=T({square_:jR});function XR(r,t=null,e=!1){let o=S(r,"x","sum");o.dtype==="bool"&&(o=kt(o,"int32"));let n={x:o},s={axis:t,keepDims:e};return v.runKernel("Sum",n,s)}var $t=T({sum_:XR});function YR(r,t="euclidean",e=null,o=!1){r=S(r,"x","norm");let n=Ry(r,t,e),s=n.shape;if(o){let a=fo(e,r.shape);s=Jr(n.shape,a)}return P(n,s)}function Ry(r,t,e=null){if(r.rank===0)return ue(r);if(r.rank!==1&&e===null)return Ry(P(r,[-1]),t,e);if(r.rank===1||typeof e=="number"||Array.isArray(e)&&e.length===1){if(t===1)return $t(ue(r),e);if(t===1/0)return Pr(ue(r),e);if(t===-1/0)return xc(ue(r),e);if(t==="euclidean"||t===2)return _e($t(to(ue(r),ct(2,"int32")),e));throw new Error(`Error in norm: invalid ord value: ${t}`)}if(Array.isArray(e)&&e.length===2){if(t===1)return Pr($t(ue(r),e[0]),e[1]-1);if(t===1/0)return Pr($t(ue(r),e[1]),e[0]);if(t===-1/0)return xc($t(ue(r),e[1]),e[0]);if(t==="fro"||t==="euclidean")return _e($t(pe(r),e));throw new Error(`Error in norm: invalid ord value: ${t}`)}throw new Error(`Error in norm: invalid axis: ${e}`)}var ts=T({norm_:YR});function ZR(r,t=null,e=!1){return ts(r,"euclidean",t,e)}var Ay=T({euclideanNorm_:ZR});function QR(r){let e={x:S(r,"x","exp")};return v.runKernel("Exp",e)}var cr=T({exp_:QR});function JR(r,t=0){let e=S(r,"x","expandDims","string_or_numeric");k(t<=e.rank,()=>"Axis must be <= rank of the tensor");let o={input:e},n={dim:t};return v.runKernel(sa,o,n)}var Cr=T({expandDims_:JR});function tA(r){let e={x:S(r,"x","expm1")};return v.runKernel(an,e)}var Dy=T({expm1_:tA});function eA(r,t){let e=S(r,"x","tile","string_or_numeric");k(e.rank===t.length,()=>`Error in transpose: rank of input ${e.rank} must match length of reps ${t}.`);let o={x:e},n={reps:t};return v.runKernel(yo,o,n)}var $o=T({tile_:eA});function rA(r,t,e,o="float32"){t==null&&(t=r);let n=rt([r,t],o),s=r<=t?r:t;for(let i=0;i<s;++i)n.set(1,i,i);let a=P(n.toTensor(),[r,t]);if(e==null)return a;if(e.length===1)return $o(Cr(a,0),[e[0],1,1]);if(e.length===2)return $o(Cr(Cr(a,0),0),[e[0],e[1],1,1]);if(e.length===3)return $o(Cr(Cr(Cr(a,0),0),0),[e[0],e[1],e[2],1,1]);throw new Error(`eye() currently supports only 1D and 2D batchShapes, but received ${e.length}D.`)}var Yl=T({eye_:rA});function oA(r){let e={x:S(r,"x","floor","float32")};return v.runKernel(cn,e)}var Zl=T({floor_:oA});function nA(r,t,e=0,o=0){let n=S(r,"x","gather"),s=S(t,"indices","gather","int32"),a={x:n,indices:s},i={axis:e,batchDims:o};return v.runKernel(la,a,i)}var Ql=T({gather_:nA});function sA(r,t){let e=S(r,"a","greater","string_or_numeric"),o=S(t,"b","greater","string_or_numeric");[e,o]=ht(e,o),vt(e.shape,o.shape);let n={a:e,b:o};return v.runKernel(un,n)}var es=T({greater_:sA});function aA(r,t){let e=S(r,"a","greaterEqual","string_or_numeric"),o=S(t,"b","greaterEqual","string_or_numeric");[e,o]=ht(e,o),vt(e.shape,o.shape);let n={a:e,b:o};return v.runKernel(pn,n)}var Jl=T({greaterEqual_:aA});function iA(r){let e={input:S(r,"input","imag")};return v.runKernel(ma,e)}var Ro=T({imag_:iA});function cA(r){let e={x:S(r,"x","isFinite")};return v.runKernel(mn,e)}var _y=T({isFinite_:cA});function lA(r){let e={x:S(r,"x","isInf")};return v.runKernel(fn,e)}var Fy=T({isInf_:lA});function uA(r){let e={x:S(r,"x","isNaN")};return v.runKernel(dn,e)}var Oy=T({isNaN_:uA});function pA(r,t=.2){let o={x:S(r,"x","leakyRelu")},n={alpha:t};return v.runKernel(fa,o,n)}var tu=T({leakyRelu_:pA});function mA(r,t){let e=S(r,"a","less","string_or_numeric"),o=S(t,"b","less","string_or_numeric");[e,o]=ht(e,o),vt(e.shape,o.shape);let n={a:e,b:o};return v.runKernel(hn,n)}var Cc=T({less_:mA});function fA(r,t){let e=S(r,"a","lessEqual","string_or_numeric"),o=S(t,"b","lessEqual","string_or_numeric");[e,o]=ht(e,o),vt(e.shape,o.shape);let n={a:e,b:o};return v.runKernel(gn,n)}var Ci=T({lessEqual_:fA});function Py(r,t,e){if(e<=0)throw new Error("The number of values should be positive.");let o={start:r,stop:t,num:e};return v.runKernel(da,{},o)}function dA(r,t=5,e=1,o=1,n=.5){let s=S(r,"x","localResponseNormalization");k(s.rank===4||s.rank===3,()=>`Error in localResponseNormalization: x must be rank 3 or 4 but got
               rank ${s.rank}.`),k(jr(t),()=>`Error in localResponseNormalization: depthRadius must be an integer but got depthRadius ${t}.`);let a=s,i=!1;s.rank===3&&(i=!0,a=P(s,[1,s.shape[0],s.shape[1],s.shape[2]]));let c={x:a},l={depthRadius:t,bias:e,alpha:o,beta:n},u=v.runKernel("LRN",c,l);return i?P(u,[u.shape[1],u.shape[2],u.shape[3]]):u}var Ly=T({localResponseNormalization_:dA});function hA(r){let e={x:S(r,"x","log","float32")};return v.runKernel("Log",e)}var eo=T({log_:hA});function gA(r){let e={x:S(r,"x","log1p")};return v.runKernel(xn,e)}var ru=T({log1p_:gA});function By(r,t){k(Es(r),()=>"The f passed in variableGrads(f) must be a function"),k(t==null||Array.isArray(t)&&t.every(l=>l instanceof Yr),()=>"The varList passed in variableGrads(f, varList) must be an array of variables");let e=t!=null;if(!e){t=[];for(let l in v.registeredVariables)t.push(v.registeredVariables[l])}let o=e?t.filter(l=>!l.trainable):null,n=t.length;t=t.filter(l=>l.trainable),k(t.length>0,()=>`variableGrads() expects at least one of the input variables to be trainable, but none of the ${n} variables is trainable.`);let s=!0,{value:a,grads:i}=v.gradients(r,t,null,s);k(i.some(l=>l!=null),()=>"Cannot find a connection between any variable and the result of the loss function y=f(x). Please make sure the operations that use variables are inside the function f passed to minimize()."),k(a.rank===0,()=>`The f passed in variableGrads(f) must return a scalar, but it returned a rank-${a.rank} tensor`);let c={};return t.forEach((l,u)=>{i[u]!=null&&(c[l.name]=i[u])}),o?.forEach(l=>c[l.name]=null),{value:a,grads:c}}function Fe(r){return v.customGrad(r)}function xA(r){let e={x:S(r,"x","neg")};return v.runKernel("Neg",e)}var xe=T({neg_:xA});function yA(r){let e={x:S(r,"x","softplus")};return v.runKernel(Fn,e)}var nu=T({softplus_:yA});function bA(r){let t=S(r,"x","logSigmoid");return Fe(o=>({value:xe(nu(xe(o))),gradFunc:a=>q(a,_r(xe(o)))}))(t)}var Vy=T({logSigmoid_:bA});function CA(r,t){let e=S(r,"a","sub"),o=S(t,"b","sub");[e,o]=ht(e,o);let n={a:e,b:o};return v.runKernel("Sub",n)}var ut=T({sub_:CA});function SA(r,t=-1){let e=S(r,"logits","logSoftmax");if(t===-1&&(t=e.rank-1),t!==e.rank-1)throw Error(`Log Softmax along a non-last dimension is not yet supported. Logits was rank ${e.rank} and axis was ${t}`);return Fe((n,s)=>{let i=Pr(n,t,!0),c=ut(n,i),l=ut(kt(c,"float32"),eo($t(cr(c),t,!0)));return s([l]),{value:l,gradFunc:(p,m)=>{let[f]=m,d=!0,g=cr(f);return ut(p,q($t(p,t,d),g))}}})(e)}var My=T({logSoftmax_:SA});function wA(r,t=null,e=!1){let o=S(r,"x","logSumExp"),n=fo(t,o.shape),s=Pr(o,n,!0),a=ut(o,s),i=cr(a),c=$t(i,n),l=eo(c),u=st(P(s,l.shape),l);if(e){let p=Jr(u.shape,n);return P(u,p)}return u}var su=T({logSumExp_:wA});function NA(r,t){let e=S(r,"a","logicalAnd","bool"),o=S(t,"b","logicalAnd","bool");vt(e.shape,o.shape);let n={a:e,b:o};return v.runKernel(yn,n)}var rs=T({logicalAnd_:NA});function TA(r){let e={x:S(r,"x","logicalNot","bool")};return v.runKernel(bn,e)}var au=T({logicalNot_:TA});function IA(r,t){let e=S(r,"a","logicalOr","bool"),o=S(t,"b","logicalOr","bool");vt(e.shape,o.shape);let n={a:e,b:o};return v.runKernel(Cn,n)}var iu=T({logicalOr_:IA});function vA(r,t){let e=S(r,"a","logicalXor","bool"),o=S(t,"b","logicalXor","bool");return vt(e.shape,o.shape),rs(iu(r,t),au(rs(r,t)))}var zy=T({logicalXor_:vA});var cu=2147483648;function kA(r,t,e="left"){let o=S(r,"sortedSequence","searchSorted"),n=S(t,"values","searchSorted"),s=o.shape[o.shape.length-1],a=n.shape[n.shape.length-1],i=P(o,[-1,s]),c=P(n,[-1,a]);if(i.rank<2)throw new Error("Sorted input argument must be at least 2-dimensional");if(i.shape[0]!==c.shape[0])throw new Error("Leading dimension of 'sortedSequence' and 'values' must match.");if(gt(c.shape)>=cu)throw new Error(`values tensor size must less than ${cu}`);if(i.shape[1]>=cu)throw new Error(`trailing dim_size must less than ${cu} for int32 output type, was ${i.shape[1]}`);let l={sortedSequence:i,values:c},u={side:e};return v.runKernel(za,l,u)}var Nc=T({searchSorted_:kA});function Wy(r,t){return Nc(r,t,"left")}function EA(r,t,e,o,n){let s=S(r,"x","maxPool"),a=1,i=s,c=!1;s.rank===3&&(c=!0,i=P(s,[1,s.shape[0],s.shape[1],s.shape[2]])),k(i.rank===4,()=>`Error in maxPool: input must be rank 4 but got rank ${i.rank}.`),k(Ne(e,a),()=>`Error in maxPool: Either strides or dilations must be 1. Got strides ${e} and dilations '${a}'`),ee("maxPool",o,n);let l={x:i},u={filterSize:t,strides:e,pad:o,dimRoundingMode:n},p=v.runKernel(ha,l,u);return c?P(p,[p.shape[1],p.shape[2],p.shape[3]]):p}var lu=T({maxPool_:EA});function $A(r,t=[1,1,1],e,o,n,s="NDHWC"){let a=S(r,"x","maxPool3d"),i=a,c=!1;a.rank===4&&(c=!0,i=P(a,[1,a.shape[0],a.shape[1],a.shape[2],a.shape[3]])),k(i.rank===5,()=>`Error in maxPool3d: x must be rank 5 but got rank ${i.rank}.`),k(s==="NDHWC",()=>`Error in maxPool3d: Only NDHWC is currently supported, but got dataFormat of ${s}`),ee("maxPool3d",o,n);let l={x:i},u={filterSize:t,strides:e,pad:o,dimRoundingMode:n,dataFormat:s},p=v.runKernel(ga,l,u);return c?P(p,[p.shape[1],p.shape[2],p.shape[3],p.shape[4]]):p}var Gy=T({maxPool3d_:$A});function RA(r,t,e,o,n=!1){let a={x:S(r,"x","maxPoolWithArgmax")},i={filterSize:t,strides:e,pad:o,includeBatchInIndex:n},c=v.runKernel(xa,a,i);return{result:c[0],indexes:c[1]}}var Uy=T({maxPoolWithArgmax_:RA});function AA(r,t){let e=S(r,"a","maximum"),o=S(t,"b","maximum");[e,o]=ht(e,o),e.dtype==="bool"&&(e=kt(e,"int32"),o=kt(o,"int32")),vt(e.shape,o.shape);let n={a:e,b:o};return v.runKernel(Sn,n)}var uu=T({maximum_:AA});function DA(r,t=null,e=!1){let n={x:S(r,"x","mean")},s={axis:t,keepDims:e};return v.runKernel(ya,n,s)}var os=T({mean_:DA});function lr(r,t="float32"){if(Vt(r),t==="complex64"){let o=lr(r,"float32"),n=lr(r,"float32");return Ae(o,n)}let e=Rs(gt(r),t);return v.makeTensor(e,r,t)}function Lr(r,t="float32"){if(Vt(r),t==="complex64"){let o=Lr(r,"float32"),n=lr(r,"float32");return Ae(o,n)}let e=ec(gt(r),t);return v.makeTensor(e,r,t)}function Hy(r,t,{indexing:e="xy"}={}){if(e!=="xy"&&e!=="ij")throw new TypeError(`${e} is not a valid third argument to meshgrid`);if(r===void 0)return[];let o=S(r,"x","meshgrid",r instanceof qt?r.dtype:"float32");if(t===void 0)return[o];let n=S(t,"y","meshgrid",t instanceof qt?t.dtype:"float32"),s=gt(o.shape),a=gt(n.shape);return e==="xy"?(o=P(o,[1,-1]),n=P(n,[-1,1]),[Et(Lr([a,1],o.dtype),o),Et(n,Lr([1,s],n.dtype))]):(o=P(o,[-1,1]),n=P(n,[1,-1]),[Et(o,Lr([1,a],o.dtype)),Et(Lr([s,1],n.dtype),n)])}function _A(r,t){let e=S(r,"a","minimum"),o=S(t,"b","minimum");[e,o]=ht(e,o),e.dtype==="bool"&&(e=kt(e,"int32"),o=kt(o,"int32")),vt(e.shape,o.shape);let n={a:e,b:o};return v.runKernel(wn,n)}var ns=T({minimum_:_A});function FA(r,t,e){k(e==="reflect"||e==="symmetric",()=>`Invalid mode. Mode must be either reflect or symmetric. Got ${e}.`);let o=S(r,"x","mirrorPad");if(o.rank===0)throw new Error("mirrorPad(scalar) is not defined. Pass non-scalar to mirrorPad");k(t.length===o.rank,()=>`Padding doesn't match input. Must be ${o.rank}. Got ${t.length}.`);let n=e==="reflect"?1:0;for(let i=0;i<o.rank;i++)k(t[i].length===2,()=>"Invalid number of paddings. Must be length of 2 each."),k(t[i][0]>=0&&t[i][0]<=o.shape[i]-n&&t[i][1]>=0&&t[i][1]<=o.shape[i]-n,()=>`Padding in dimension ${i} cannot be greater than or equal to ${o.shape[i]-n} or less than 0 for input of shape ${o.shape}`);let s={paddings:t,mode:e},a={x:o};return v.runKernel(ba,a,s)}var Ky=T({mirrorPad_:FA});function OA(r,t){let e=S(r,"a","mod"),o=S(t,"b","mod");[e,o]=ht(e,o);let n={a:e,b:o};return v.runKernel("Mod",n)}var qy=T({mod_:OA});function PA(r,t=null,e=!1){r=S(r,"x","moments");let o=fo(t,r.shape),n=os(r,o,e),s=n.shape;e||(s=Jr(n.shape,o));let a=pe(ut(kt(r,"float32"),P(n,s))),i=os(a,o,e);return{mean:n,variance:i}}var jy=T({moments_:PA});function LA(r,t,e,o){let n=S(t,"data","multiRNNCell"),s=Yn(e,"c","multiRNNCell"),a=Yn(o,"h","multiRNNCell"),i=n,c=[];for(let p=0;p<r.length;p++){let m=r[p](i,s[p],a[p]);c.push(m[0]),c.push(m[1]),i=m[1]}let l=[],u=[];for(let p=0;p<c.length;p+=2)l.push(c[p]),u.push(c[p+1]);return[l,u]}var Xy=T({multiRNNCell_:LA});function BA(r,t,e,o=!1){let n=S(r,"logits","multinomial"),s=n.size,a=n.rank;if(s<2)throw new Error(`Error in multinomial: you need at least 2 outcomes, but got ${s}.`);if(a>2)throw new Error(`Rank of probabilities must be 1 or 2, but is ${a}`);e=e||Math.random();let c={logits:a===1?P(n,[1,-1]):n},l={numSamples:t,seed:e,normalized:o},u=v.runKernel(Ca,c,l);return a===1?P(u,[u.size]):u}var Yy=T({multinomial_:BA});function VA(r,t){let e=S(r,"a","notEqual","string_or_numeric"),o=S(t,"b","notEqual","string_or_numeric");[e,o]=ht(e,o),vt(e.shape,o.shape);let n={a:e,b:o};return v.runKernel(Tn,n)}var pu=T({notEqual_:VA});function MA(r,t,e=1,o=0,n="int32"){if(t<2)throw new Error(`Error in oneHot: depth must be >=2, but it is ${t}`);let a={indices:S(r,"indices","oneHot","int32")},i={dtype:n,depth:t,onValue:e,offValue:o};return v.runKernel(Ia,a,i)}var Zy=T({oneHot_:MA});function zA(r){let e={x:S(r,"x","onesLike")};return v.runKernel(Ta,e)}var Qy=T({onesLike_:zA});function WA(r,t){let e=S(r,"v1","outerProduct"),o=S(t,"v2","outerProduct");k(e.rank===1&&o.rank===1,()=>`Error in outerProduct: inputs must be rank 1, but got ranks ${e.rank} and ${o.rank}.`);let n=P(e,[-1,1]),s=P(o,[1,-1]);return Et(n,s)}var Jy=T({outerProduct_:WA});function GA(r,t,e=0){let o=S(r,"x","pad");if(o.rank===0)throw new Error("pad(scalar) is not defined. Pass non-scalar to pad");let n={paddings:t,constantValue:e},s={x:o};return v.runKernel(ka,s,n)}var Br=T({pad_:GA});function UA(r,t,e=0){return k(t.length===2,()=>"Invalid number of paddings. Must be length of 2."),Br(r,[t],e)}var tb=T({pad1d_:UA});function HA(r,t,e=0){return k(t.length===2&&t[0].length===2&&t[1].length===2,()=>"Invalid number of paddings. Must be length of 2 each."),Br(r,t,e)}var eb=T({pad2d_:HA});function KA(r,t,e=0){return k(t.length===3&&t[0].length===2&&t[1].length===2&&t[2].length===2,()=>"Invalid number of paddings. Must be length of 2 each."),Br(r,t,e)}var rb=T({pad3d_:KA});function qA(r,t,e=0){return k(t.length===4&&t[0].length===2&&t[1].length===2&&t[2].length===2&&t[3].length===2,()=>"Invalid number of paddings. Must be length of 2 each."),Br(r,t,e)}var ob=T({pad4d_:qA});function jA(r,t,e){let o=S(r,"x","spaceToBatchND");k(o.rank>=1+t.length,()=>`input rank ${o.rank} should be > than [blockShape] ${t.length}`),k(e.length===t.length,()=>`paddings.shape[0] ${e.length} must be equal to [blockShape] ${t.length}`),k(o.shape.reduce((a,i,c)=>c>0&&c<=t.length?a&&(i+e[c-1][0]+e[c-1][1])%t[c-1]===0:a,!0),()=>`input spatial dimensions ${o.shape.slice(1)} with paddings ${e.toString()} must be divisible by blockShapes ${t.toString()}`);let n={x:o},s={blockShape:t,paddings:e};return v.runKernel(Ua,n,s)}var mu=T({spaceToBatchND_:jA});function XA(r,t,e,o,n,s,a){n==null&&(n=[1,1]),s==null&&(s=1),o===0&&(o="valid");let i=S(r,"x","maxPool"),c=i,l=!1;i.rank===3&&(l=!0,c=P(i,[1,i.shape[0],i.shape[1],i.shape[2]])),k(Ne(s,n),()=>`Error in pool: Either strides or dilations must be 1. Got strides ${s} and dilations '${n}'`);let u=ud(c.shape,t,s,n,o),p=[u.dilationHeight,u.dilationWidth],m;o==="same"?m=ZA([u.filterHeight,u.filterWidth],p):m=[[0,0],[0,0]];let f=p[0]===1&&p[1]===1,[d,g]=YA([u.inHeight,u.inWidth],p,m),h=f?o:"valid",x=f?c:mu(c,p,d),N=(e==="avg"?()=>Ml(x,t,s,h,a):()=>lu(x,t,s,h,a))(),w=f?N:zl(N,p,g);return l?P(w,[w.shape[1],w.shape[2],w.shape[3]]):w}function YA(r,t,e){let o=e.map(u=>u[0]),n=e.map(u=>u[1]),s=r.concat(o,n),a=t.map((u,p)=>(u-s[p]%u)%u),i=n.map((u,p)=>u+a[p]),c=t.map((u,p)=>[o[p],i[p]]),l=t.map((u,p)=>[0,a[p]]);return[c,l]}function ZA(r,t){let o=r.map((a,i)=>a+(a-1)*(t[i]-1)).map(a=>a-1),n=o.map(a=>Math.floor(a/2)),s=o.map((a,i)=>a-n[i]);return o.map((a,i)=>[n[i],s[i]])}var nb=T({pool_:XA});function QA(r,t){let e=S(r,"x","prelu"),o=S(t,"alpha","prelu"),n={x:e,alpha:o};return v.runKernel(Ea,n)}var fu=T({prelu_:QA});function JA(r,t=null,e=!1){let o=S(r,"x","prod");o.dtype==="bool"&&(o=kt(o,"int32"));let n={x:o},s={axis:t,keepDims:e};return v.runKernel($a,n,s)}var sb=T({prod_:JA});function tD(r,t,e,o){let n=r.map((u,p)=>S(u,`tensors${p}`,"raggedGather","int32")),s=S(t,"paramsDenseValues","raggedGather"),a=S(e,"indices","raggedGather","int32"),i={paramsNestedSplits:n,paramsDenseValues:s,indices:a},c={outputRaggedRank:o},l=v.runKernel(Ra,i,c);return{outputNestedSplits:l.slice(0,l.length-1),outputDenseValues:l[l.length-1]}}var ab=T({raggedGather_:tD});function eD(r,t,e){let o=S(r,"starts","raggedRange"),n=S(t,"limits","raggedRange",o.dtype),s=S(e,"deltas","raggedRange",o.dtype),a={starts:o,limits:n,deltas:s},i=v.runKernel(Aa,a);return{rtNestedSplits:i[0],rtDenseValues:i[1]}}var ib=T({raggedRange_:eD});function rD(r,t,e,o,n){let s=S(r,"shape","raggedTensorToTensor","int32"),a=S(t,"values","raggedTensorToTensor"),i=S(e,"defaultValue","raggedTensorToTensor",a.dtype),c=o.map((p,m)=>S(p,`tensors${m}`,"raggedTensorToTensor","int32")),l={shape:s,values:a,defaultValue:i,rowPartitionTensors:c},u={rowPartitionTypes:n};return v.runKernel(Da,l,u)}var cb=T({raggedTensorToTensor_:rD});function oD(r,t,e){Vt(r);let o=gt(r),n=null;if(e==null||e==="float32")n=new Float32Array(o);else if(e==="int32")n=new Int32Array(o);else if(e==="bool")n=new Uint8Array(o);else throw new Error(`Unknown data type ${e}`);for(let s=0;s<o;s++)n[s]=t();return v.makeTensor(n,r,e)}var lb=T({rand_:oD});var xu=Sf(bd());var as=class{constructor(t,e,o,n,s){this.mean=t,this.stdDev=e,this.dtype=o,this.nextVal=NaN,this.truncated=n,this.truncated&&(this.upper=this.mean+this.stdDev*2,this.lower=this.mean-this.stdDev*2);let a=s||Math.random();this.random=xu.alea(a.toString())}nextValue(){if(!isNaN(this.nextVal)){let n=this.nextVal;return this.nextVal=NaN,n}let t,e,o=!1;for(;!o;){let n,s,a;do n=2*this.random()-1,s=2*this.random()-1,a=n*n+s*s;while(a>=1||a===0);let i=Math.sqrt(-2*Math.log(a)/a);t=this.mean+this.stdDev*n*i,e=this.mean+this.stdDev*s*i,(!this.truncated||this.isValidTruncated(t))&&(o=!0)}return(!this.truncated||this.isValidTruncated(e))&&(this.nextVal=this.convertValue(e)),this.convertValue(t)}convertValue(t){return this.dtype==null||this.dtype==="float32"?t:Math.round(t)}isValidTruncated(t){return t<=this.upper&&t>=this.lower}},hu=class{constructor(t,e,o,n){this.alpha=t,this.beta=1/e,this.dtype=o;let s=n||Math.random();this.randu=xu.alea(s.toString()),this.randn=new as(0,1,o,!1,this.randu()),t<1?this.d=t+2/3:this.d=t-1/3,this.c=1/Math.sqrt(9*this.d)}nextValue(){let t,e,o,n,s,a;for(;;){do n=this.randn.nextValue(),a=1+this.c*n;while(a<=0);if(a*=a*a,t=n*n,e=1-.331*t*t,o=.5*t+this.d*(1-a+Math.log(a)),s=this.randu(),s<e||Math.log(s)<o)break}return a=1/this.beta*this.d*a,this.alpha<1&&(a*=Math.pow(this.randu(),1/this.alpha)),this.convertValue(a)}convertValue(t){return this.dtype==="float32"?t:Math.round(t)}},gu=class{constructor(t=0,e=1,o,n){if(this.canReturnFloat=()=>this.dtype==null||this.dtype==="float32",this.min=t,this.range=e-t,this.dtype=o,n==null&&(n=Math.random()),typeof n=="number"&&(n=n.toString()),!this.canReturnFloat()&&this.range<=1)throw new Error(`The difference between ${t} - ${e} <= 1 and dtype is not float`);this.random=xu.alea(n)}convertValue(t){return this.canReturnFloat()?t:Math.round(t)}nextValue(){return this.convertValue(this.min+this.range*this.random())}};function uD(r,t,e=1,o="float32",n){if(Vt(r),e==null&&(e=1),o==null&&(o="float32"),o!=="float32"&&o!=="int32")throw new Error(`Unsupported data type ${o}`);let s=new hu(t,e,o,n),a=rt(r,o);for(let i=0;i<a.values.length;i++)a.values[i]=s.nextValue();return a.toTensor()}var vb=T({randomGamma_:uD});function pD(r,t=0,e=1,o,n){if(Vt(r),o!=null&&o==="bool")throw new Error(`Unsupported data type ${o}`);let s=new as(t,e,o,!1,n),a=rt(r,o);for(let i=0;i<a.values.length;i++)a.values[i]=s.nextValue();return a.toTensor()}var yu=T({randomNormal_:pD});function mD(r,t,e){if(t!=null&&t==="bool")throw new Error(`Unsupported data type ${t}`);return yu(r,0,1,t,e)}var kb=T({randomStandardNormal_:mD});function fD(r,t=0,e=1,o="float32",n){Vt(r);let s=rt(r,o),a=new gu(t,e,null,n);for(let i=0;i<s.values.length;i++)s.values[i]=a.nextValue();return s.toTensor()}var Si=T({randomUniform_:fD});function dD(r,t,e,o){return Si(r,t,e,"int32",o)}var Eb=T({randomUniformInt_:dD});function Ao(r,t,e=1,o="float32"){if(e===0)throw new Error("Cannot have a step of zero");let n={start:r,stop:t,step:e,dtype:o};return v.runKernel(_a,{},n)}function hD(r){let e={input:S(r,"input","real")};return v.runKernel(Fa,e)}var ro=T({real_:hD});function gD(r){let e={x:S(r,"x","reciprocal")};return v.runKernel(In,e)}var $b=T({reciprocal_:gD});function xD(r){let e={x:S(r,"x","relu")};return v.runKernel(vn,e)}var Do=T({relu_:xD});function yD(r){let e={x:S(r,"x","relu6")};return v.runKernel(kn,e)}var bu=T({relu6_:yD});function bD(r,t){let o={x:S(r,"x","reverse")},n={dims:t};return v.runKernel(Ba,o,n)}var tr=T({reverse_:bD});function CD(r){let t=S(r,"x","reverse");return k(t.rank===1,()=>`Error in reverse1D: x must be rank 1 but got rank ${t.rank}.`),tr(t,0)}var Rb=T({reverse1d_:CD});function SD(r,t){let e=S(r,"x","reverse");return k(e.rank===2,()=>`Error in reverse2D: x must be rank 2 but got rank ${e.rank}.`),tr(e,t)}var Ab=T({reverse2d_:SD});function wD(r,t){let e=S(r,"x","reverse");return k(e.rank===3,()=>`Error in reverse3D: x must be rank 3 but got rank ${e.rank}.`),tr(e,t)}var Db=T({reverse3d_:wD});function ND(r,t){let e=S(r,"x","reverse");return k(e.rank===4,()=>`Error in reverse4D: x must be rank 4 but got rank ${e.rank}.`),tr(e,t)}var _b=T({reverse4d_:ND});function TD(r){let e={x:S(r,"x","round")};return v.runKernel(En,e)}var Cu=T({round_:TD});function ID(r){let e={x:S(r,"x","rsqrt","float32")};return v.runKernel($n,e)}var Fb=T({rsqrt_:ID});function vD(r){let e={x:S(r,"x","selu")};return v.runKernel(Rn,e)}var Ob=T({selu_:vD});function kD(r,t,e,o,n,s=[1,1],a="NHWC"){let i=S(r,"x","separableConv2d"),c=S(t,"depthwiseFilter","separableConv2d"),l=S(e,"pointwiseFilter","separableConv2d"),u=i,p=!1;if(i.rank===3&&(p=!0,u=P(i,[1,i.shape[0],i.shape[1],i.shape[2]])),a==="NCHW")throw new Error("separableConv2d currently does not support dataFormat NCHW; only NHWC is supported");k(u.rank===4,()=>`Error in separableConv2d: input must be rank 4, but got rank ${u.rank}.`),k(c.rank===4,()=>`Error in separableConv2d: depthwise filter must be rank 4, but got rank ${c.rank}.`),k(l.rank===4,()=>`Error in separableConv2d: pointwise filter must be rank 4, but got rank ${c.rank}.`),k(l.shape[0]===1,()=>`Error in separableConv2d: the first dimension of pointwise filter  must be 1, but got ${l.shape[0]}.`),k(l.shape[1]===1,()=>`Error in separableConv2d: the second dimension of pointwise filter must be 1, but got ${l.shape[1]}.`);let m=c.shape[2],f=c.shape[3];k(l.shape[2]===m*f,()=>`Error in separableConv2d: the third dimension of pointwise filter must be ${m*f}, but got ${l.shape[2]}.`);let d=bi(u,c,o,n,a,s),h=ko(d,l,1,"valid",a);return p?P(h,[h.shape[1],h.shape[2],h.shape[3]]):h}var Pb=T({separableConv2d_:kD});async function ED(r,t){let e=S(r,"x","setdiff1d"),o=S(t,"y","setdiff1d");k(e.dtype===o.dtype,()=>`x and y should have the same dtype, but got x (${e.dtype}) and y (${o.dtype}).`),k(e.rank===1,()=>`x should be 1D tensor, but got x (${e.shape}).`),k(o.rank===1,()=>`y should be 1D tensor, but got y (${o.shape}).`);let n=await e.data(),s=await o.data(),a=new Set(s),i=0;for(let u=0;u<n.length;u++)a.has(n[u])||i++;let c=new It([i],e.dtype),l=new It([i],"int32");for(let u=0,p=0;u<n.length;u++)a.has(n[u])||(c.values[p]=n[u],l.values[p]=u,p++);return[c.toTensor(),l.toTensor()]}var Lb=ED;function $D(r){let e={x:S(r,"x","sign")};return v.runKernel(Dn,e)}var Bb=T({sign_:$D});function RD(r){let e={x:S(r,"x","sin","float32")};return v.runKernel("Sin",e)}var Vb=T({sin_:RD});function AD(r){let e={x:S(r,"x","sinh")};return v.runKernel(An,e)}var Mb=T({sinh_:AD});function DD(r,t,e){let o=S(r,"x","slice1d");return k(o.rank===1,()=>`slice1d expects a rank-1 tensor, but got a rank-${o.rank} tensor`),wt(o,[t],[e])}var zb=T({slice1d_:DD});function _D(r,t,e){let o=S(r,"x","slice2d");return k(o.rank===2,()=>`slice2d expects a rank-2 tensor, but got a rank-${o.rank} tensor`),wt(o,t,e)}var Wb=T({slice2d_:_D});function FD(r,t,e){let o=S(r,"x","slice3d");return k(o.rank===3,()=>`slice3d expects a rank-3 tensor, but got a rank-${o.rank} tensor`),wt(o,t,e)}var Gb=T({slice3d_:FD});function OD(r,t,e){let o=S(r,"x","slice4d");return k(o.rank===4,()=>`slice4d expects a rank-4 tensor, but got a rank-${o.rank} tensor`),wt(o,t,e)}var Ub=T({slice4d_:OD});function PD(r,t=-1){let e=S(r,"logits","softmax","float32");if(t===-1&&(t=e.rank-1),t!==e.rank-1)throw Error(`Softmax along a non-last dimension is not yet supported. Logits was rank ${e.rank} and dim was ${t}`);let o={logits:e},n={dim:t};return v.runKernel(Ka,o,n)}var Hb=T({softmax_:PD});function LD(r){k(r.dtype==="complex64",()=>`The dtype for tf.spectral.fft() must be complex64 but got ${r.dtype}.`);let t={input:r};return v.runKernel("FFT",t)}var wi=T({fft_:LD});function BD(r){k(r.dtype==="complex64",()=>`The dtype for tf.spectral.ifft() must be complex64 but got ${r.dtype}.`);let t={input:r};return v.runKernel(pa,t)}var is=T({ifft_:BD});function VD(r){let t=r.shape[r.shape.length-1],e=r.size/t,o;if(t<=2){let n=P(r,[e,t]);o=is(n)}else{let n=[e,2*(t-1)],s=P(ro(r),[e,t]),a=P(Ro(r),[e,t]),i=tr(wt(s,[0,1],[e,t-2]),1),c=q(tr(wt(a,[0,1],[e,t-2]),1),ct(-1)),l=Ot([s,i],1),u=Ot([a,c],1),p=P(Ae(l,u),[n[0],n[1]]);o=is(p)}if(o=ro(o),r.rank===3&&r.shape[0]!==0){let n=o,s=r.shape[0];o=P(o,[s,o.shape[0]/s,o.shape[1]]),n.dispose()}return o}var wu=T({irfft_:VD});function MD(r,t,e=0){let n={x:S(r,"x","split")},s={numOrSizeSplits:t,axis:e};return v.runKernel(Ha,n,s)}var oo=T({split_:MD});function zD(r,t){k(r.dtype==="float32",()=>`The dtype for rfft() must be real value but got ${r.dtype}`);let e=r.shape[r.shape.length-1],o=r.size/e,n;if(t!=null&&t<e){let d=r.shape.map(h=>0),g=r.shape.map(h=>h);g[r.shape.length-1]=t,n=wt(r,d,g),e=t}else if(t!=null&&t>e){let d=r.shape.map(g=>g);d[r.shape.length-1]=t-e,n=Ot([r,lr(d)],r.shape.length-1),e=t}else n=r;let s=ne(n),a=P(Ae(n,s),[o,e]),i=wi(a),c=Math.floor(e/2)+1,l=ro(i),u=Ro(i),p=oo(l,[c,e-c],l.shape.length-1),m=oo(u,[c,e-c],u.shape.length-1),f=n.shape.slice();return f[n.shape.length-1]=c,P(Ae(p[0],m[0]),f)}var Ni=T({rfft_:zD});function WD(r,t){let e=S(r,"a","squaredDifference"),o=S(t,"b","squaredDifference");[e,o]=ht(e,o),vt(e.shape,o.shape);let n={a:e,b:o},s={};return v.runKernel(Pn,n,s)}var Nu=T({squaredDifference_:WD});function GD(r,t){let e=S(r,"x","squeeze","string_or_numeric");return P(e,Nf(e.shape,t).newShape)}var Ti=T({squeeze_:GD});function UD(r,t=0){let e=Yn(r,"tensors","stack","string_or_numeric");k(e.length>=1,()=>"Pass at least one tensor to tf.stack"),e.length>0&&k(t<=e[0].rank,()=>"Axis must be <= rank of the tensor");let o=e,n={axis:t};return v.runKernel(va,o,n)}var ke=T({stack_:UD});function HD(r,t=0){let o={x:S(r,"x","step")},n={alpha:t};return v.runKernel(Vn,o,n)}var Tu=T({step_:HD});function KD(r,t,e,o,n=0,s=0,a=0,i=0,c=0){let u={x:S(r,"x","stridedSlice","string_or_numeric")},p={begin:t,end:e,strides:o,beginMask:n,endMask:s,ellipsisMask:a,newAxisMask:i,shrinkAxisMask:c};return v.runKernel(Qa,u,p)}var Kb=T({stridedSlice_:KD});function qD(r){let e={x:S(r,"x","tan","float32")};return v.runKernel("Tan",e)}var qb=T({tan_:qD});function me(r,t){Qe(r);let e=Re(r,t);if(e.length!==1)throw new Error("tensor1d() requires values to be a flat/TypedArray");return Ie(r,null,e,t)}function _o(r,t,e){if(Qe(r),t!=null&&t.length!==2)throw new Error("tensor2d() requires shape to have two numbers");let o=Re(r,e);if(o.length!==2&&o.length!==1)throw new Error("tensor2d() requires values to be number[][] or flat/TypedArray");if(o.length===1&&t==null)throw new Error("tensor2d() requires shape to be provided when `values` are a flat/TypedArray");return Ie(r,t,o,e)}function jb(r,t,e){if(Qe(r),t!=null&&t.length!==3)throw new Error("tensor3d() requires shape to have three numbers");let o=Re(r,e);if(o.length!==3&&o.length!==1)throw new Error("tensor3d() requires values to be number[][][] or flat/TypedArray");if(o.length===1&&t==null)throw new Error("tensor3d() requires shape to be provided when `values` are a flat array");return Ie(r,t,o,e)}function Cd(r,t,e){if(Qe(r),t!=null&&t.length!==4)throw new Error("tensor4d() requires shape to have four numbers");let o=Re(r,e);if(o.length!==4&&o.length!==1)throw new Error("tensor4d() requires values to be number[][][][] or flat/TypedArray");if(o.length===1&&t==null)throw new Error("tensor4d() requires shape to be provided when `values` are a flat array");return Ie(r,t,o,e)}function Xb(r,t,e){if(Qe(r),t!=null&&t.length!==5)throw new Error("tensor5d() requires shape to have five numbers");let o=Re(r,e);if(o.length!==5&&o.length!==1)throw new Error("tensor5d() requires values to be number[][][][][] or flat/TypedArray");if(o.length===1&&t==null)throw new Error("tensor5d() requires shape to be provided when `values` are a flat array");return Ie(r,t,o,e)}function Yb(r,t,e){if(Qe(r),t!=null&&t.length!==6)throw new Error("tensor6d() requires shape to have six numbers");let o=Re(r,e);if(o.length!==6&&o.length!==1)throw new Error("tensor6d() requires values to be number[][][][][][] or flat/TypedArray");if(o.length===1&&t==null)throw new Error("tensor6d() requires shape to be provided when `values` are a flat array");return t=t||o,Ie(r,t,o,e)}function Zb(r,t,e){let o=t.rank>1?t.shape[t.rank-1]:1,n=t.rank>1?t.rank-1:1,s=`Must have updates.shape = indices.shape[:batchDim] + shape[sliceDim:], got updates.shape: ${e.shape}, indices.shape: ${t.shape}, shape: ${r}, sliceDim: ${o}, and batchDim: ${n}.`;if(e.rank<n)throw new Error(s+` update.rank < ${n}. `);if(r.length<o+(e.rank-n))throw new Error(s+` Output shape length < ${o+(e.rank-n)}`);if(e.rank!==n+r.length-o)throw new Error(s+` update.rank != ${n+r.length-o}`);for(let a=0;a<n;++a)if(e.shape[a]!==t.shape[a])throw new Error(s+` updates.shape[${a}] (${e.shape[a]}) != indices.shape[${a}] (${t.shape[a]}).`);for(let a=0;a<e.rank-n;++a)if(e.shape[a+n]!==r[a+o])throw new Error(s+` updates.shape[${a+n}] (${e.shape[a+n]}) != shape[${a+n}] (${r[a+n]})`)}function kc(r,t,e){if(t.rank<1)throw new Error(`tf.scatterND() expects the indices to be rank 1 or higher, but the rank was ${t.rank}.`);if(r.rank<1)throw new Error(`tf.scatterND() expects the updates to be rank 1 or higher, but the rank was ${r.rank}.`);if(t.dtype!=="int32")throw new Error(`The dtype of 'indices' should be int32, but got dtype: ${t.dtype}`);if(e.length<1)throw new Error(`Output rank must be greater or equal to 1, but got shape: ${e}`);if(e.length===0){if(t.size===0)throw new Error(`Indices specified for empty output. indices shape: ${t.shape}`);if(r.size===0)throw new Error(`Updates specified for empty output. updates shape: ${r.shape}`)}Zb(e,t,r)}function jD(r,t,e){let o=t.shape.length,n=o>1?t.shape[o-1]:1,s=e.length,a=1;for(let p=n;p<s;++p)a*=e[p];let i=n<1?1:n,c=gt(t.shape)/i,l=[...kr(e.slice(0,n)),1],u=gt(e);return{sliceRank:n,numUpdates:c,sliceSize:a,strides:l,outputSize:u}}function XD(r,t,e){let o=S(r,"tensor","tensorScatterupdate"),n=S(t,"indices","tensorScatterupdate","int32"),s=S(e,"updates","tensorScatterupdate");if(kc(s,n,o.shape),o.dtype!==s.dtype)throw new Error(`tensor and updates must have the same dtype, instead they are ${o.dtype} and ${s.dtype}.`);let a={tensor:o,indices:n,updates:s},i={};return v.runKernel(Ma,a,i)}var Jb=T({tensorScatterUpdate_:XD});function YD(r,t=1,e=!0){let o=S(r,"x","topk");if(o.rank===0)throw new Error("topk() expects the input to be of rank 1 or higher");let n=o.shape[o.shape.length-1];if(t<0)throw new Error(`'k' passed to topk() must be >= 0 but got ${t}`);if(t>n)throw new Error(`'k' passed to topk() must be <= the last dimension (${n}) but got ${t}`);let s={x:o},a={k:t,sorted:e},[i,c]=v.runKernel(ri,s,a);return{values:i,indices:c}}var t0=T({topk_:YD});function ZD(r,t=0,e=1,o,n){if(Vt(r),o!=null&&o==="bool")throw new Error("Unsupported data type $ { dtype }");let s=new as(t,e,o,!0,n),a=rt(r,o);for(let i=0;i<a.values.length;i++)a.values[i]=s.nextValue();return a.toTensor()}var e0=T({truncatedNormal_:ZD});function QD(r,t=0){let e=S(r,"x","unique","string_or_numeric");k(e.rank>0,()=>"The input tensor must be at least 1D");let o={x:e},n={axis:t},[s,a]=v.runKernel(ni,o,n);return{values:s,indices:a}}var r0=T({unique_:QD});function JD(r,t,e){let o=S(r,"x","unsortedSegmentSum"),n=S(t,"segmentIds","unsortedSegmentSum","int32");k(jr(e),()=>"numSegments must be of dtype int");let s={x:o,segmentIds:n},a={numSegments:e};return v.runKernel(ai,s,a)}var o0=T({unsortedSegmentSum_:JD});function t_(r,t=0){let e=S(r,"x","unstack","string_or_numeric");k(t>=-e.shape.length&&t<e.shape.length,()=>`Axis = ${t} is not in [-${e.shape.length}, ${e.shape.length})`);let o={value:e},n={axis:t};return v.runKernel(si,o,n)}var er=T({unstack_:t_});function n0(r,t){return Nc(r,t,"right")}function s0(r,t=!0,e,o){return v.makeVariable(r,t,e,o)}function Iu(r,t){let e=[];for(let s=0;s<t.length;s++)t[s]&&e.push(s);let o=rt(r,"int32"),n=rt([e.length,r.length],"int32");for(let s=0;s<e.length;s++){let a=o.indexToLoc(e[s]),i=s*r.length;n.values.set(a,i)}return n.toTensor()}async function e_(r){let t=S(r,"condition","whereAsync","bool"),e=await t.data(),o=Iu(t.shape,e);return r!==t&&t.dispose(),o}var vu=e_;async function r_(r,t,e){let o=S(r,"tensor","boolMask"),n=S(t,"mask","boolMask","bool"),s=e??0,a=n.rank,i=o.shape;k(a>0,()=>"mask cannot be scalar"),Kt(i.slice(s,s+a),n.shape,"mask's shape must match the first K dimensions of tensor's shape,");let c=1;for(let g=s;g<s+a;g++)c*=i[g];let l=i.slice(0,s).concat([c],i.slice(s+a)),u=P(o,l),p=P(n,[-1]),m=await vu(p),f=Ti(m,[1]),d=Ql(u,f,s);return r!==o&&o.dispose(),t!==n&&n.dispose(),f.dispose(),u.dispose(),p.dispose(),m.dispose(),d}var o_=r_;function n_(r,t,e){let o=S(r,"x","transpose");if(t==null&&(t=o.shape.map((a,i)=>i).reverse()),k(o.rank===t.length,()=>`Error in transpose: rank of input ${o.rank} must match length of perm ${t}.`),t.forEach(a=>{k(a>=0&&a<o.rank,()=>`All entries in 'perm' must be between 0 and ${o.rank-1} but got ${t}`)}),o.rank<=1)return o.clone();let n={x:o},s={perm:t};return o.dtype==="complex64"?dt(()=>{let a=ro(o),i=Ro(o);return a=v.runKernel(bo,{x:a},s),i=v.runKernel(bo,{x:i},s),e&&(i=xe(i)),Ae(a,i)}):v.runKernel(bo,n,s)}var ku=T({transpose_:n_});function s_(r,t,e,o,n=!0){let s=S(r,"v","movingAverage"),a=S(t,"x","movingAverage"),i=S(e,"decay","movingAverage");cx(s,a),k(We(s.shape,a.shape),()=>"Shape mismatch in v and x");let c=ct(1),l=ut(c,i),u=q(ut(a,s),l);if(n){k(o!=null,()=>"When using zeroDebias: true, step is required.");let p=S(o,"step","movingAverage");u=St(u,ut(c,to(i,p)))}return st(s,u)}var a_=T({movingAverage_:s_});function i_(r,t,e){Vt(e);let o=S(r,"indices","scatterND","int32"),n=S(t,"updates","scatterND");kc(n,o,e);let s={indices:o,updates:n},a={shape:e};return v.runKernel(Va,s,a)}var c_=T({scatterND_:i_});function a0(r,t,e,o){if(r.dtype!=="int32")throw new Error(`tf.sparseToDense() expects the indices to be int32 type, but the dtype was ${r.dtype}.`);if(r.rank>2)throw new Error(`sparseIndices should be a scalar, vector, or matrix, but got shape ${r.shape}.`);let n=r.rank>0?r.shape[0]:1,s=r.rank>1?r.shape[1]:1;if(e.length!==s)throw new Error(`outputShape has incorrect number of elements:, ${e.length}, should be: ${s}.`);let a=t.size;if(!(t.rank===0||t.rank===1&&a===n))throw new Error(`sparseValues has incorrect shape ${t.shape}, should be [] or [${n}]`);if(t.dtype!==o.dtype)throw new Error("sparseValues.dtype must match defaultValues.dtype")}function u_(r,t,e,o=0){Vt(e);let n=S(r,"sparseIndices","sparseToDense","int32"),s=S(t,"sparseValues","sparseToDense","string_or_numeric"),a=S(o,"defaultValue","sparseToDense",s.dtype);a0(n,s,e,a);let i={sparseIndices:n,sparseValues:s,defaultValue:a},c={outputShape:e};return v.runKernel(Za,i,c)}var p_=T({sparseToDense_:u_});function m_(r,t){let e=S(t,"indices","gatherND","int32"),n={params:S(r,"x","gatherND","string_or_numeric"),indices:e};return v.runKernel(ua,n)}var f_=T({gatherND_:m_});function i0(r,t){if(t==null)return r.shape.slice();if(We(r.shape,t))return t;if(r.shape.length===t.length){let e=[];for(let o=0;o<r.shape.length;o++)t[o]==null&&r.shape[o]!=null?e.push(r.shape[o]):e.push(t[o]);return e}return t}function d_(r,t,e,o){let n=S(r,"x","dropout");if(k(n.dtype==="float32",()=>`x has to be a floating point tensor since it's going to be scaled, but got a ${n.dtype} tensor instead.`),k(t>=0&&t<1,()=>`rate must be a float in the range [0, 1), but got ${t}.`),t===0)return r instanceof qt?n.clone():n;let s=i0(n,e),a=1-t,i=St(Zl(st(Si(s,0,1,"float32",o),a)),a);return q(n,i)}var h_=T({dropout_:d_});function Sd(r){return Math.floor(Math.pow(2,Math.ceil(Math.log(r)/Math.log(2))))}function Ec(r,t,e){let o=1-r%2,n=new Float32Array(r);for(let s=0;s<r;++s){let a=2*Math.PI*s/(r+o-1);n[s]=t-e*Math.cos(a)}return me(n,"float32")}async function g_(r,t,e=1){let o=S(r,"predictions","inTopK"),n=S(t,"targets","inTopK");k(o.rank>1,()=>`inTopK() expects the predictions to be of rank 2 or higher, but got ${o.rank}`),k(o.rank-1===n.rank,()=>`predictions rank should be 1 larger than targets rank, but got predictions rank ${o.rank} and targets rank ${n.rank}`),Kt(o.shape.slice(0,o.shape.length-1),n.shape,"predictions's shape should be align with the targets' shape, except the last dimension.");let s=o.shape[o.shape.length-1];k(e>0&&e<=s,()=>`'k' passed to inTopK() must be > 0 && <= the predictions last dimension (${s}), but got ${e}`);let a=await o.data(),i=await n.data(),[c,l]=[a.length/s,s],u=Tf("bool",c);for(let p=0;p<c;p++){let m=p*l,f=a.subarray(m,m+l),d=[];for(let g=0;g<f.length;g++)d.push({value:f[g],index:g});d.sort((g,h)=>h.value-g.value),u[p]=0;for(let g=0;g<e;g++)if(d[g].index===i[p]){u[p]=1;break}}return r!==o&&o.dispose(),t!==n&&n.dispose(),ve(u,n.shape,"bool")}var x_=g_;var wd={};_t(wd,{conv2d:()=>l0,depthwiseConv2d:()=>m0,matMul:()=>f0});function y_(r,t,e,o,n,s="NHWC",a){let i=r;r.rank===3&&(i=P(r,[1,r.shape[0],r.shape[1],r.shape[2]]));let c=t;c.rank===3&&(c=P(t,[1,t.shape[0],t.shape[1],t.shape[2]])),k(i.rank===4,()=>`Error in conv2dDerFilter: input must be rank 4, but got shape ${i.shape}.`),k(c.rank===4,()=>`Error in conv2dDerFilter: dy must be rank 4, but got shape ${c.shape}.`),k(e.length===4,()=>`Error in conv2dDerFilter: filterShape must be length 4, but got ${e}.`);let l=s==="NHWC"?i.shape[3]:i.shape[1],u=s==="NHWC"?c.shape[3]:c.shape[1];k(l===e[2],()=>`Error in conv2dDerFilter: depth of input ${l}) must match input depth in filter (${e[2]}.`),k(u===e[3],()=>`Error in conv2dDerFilter: depth of dy (${u}) must match output depth for filter (${e[3]}).`),ee("conv2dDerFilter",n,a);let p={x:i,dy:c},m={strides:o,pad:n,dataFormat:s,dimRoundingMode:a,filterShape:e};return v.runKernel(Us,p,m)}var c0=T({conv2DBackpropFilter_:y_});function cs(r,t,e){if(e==null||e==="linear")return r;if(e==="relu")return q(r,Tu(t));throw new Error(`Cannot compute gradient for fused activation ${e}.`)}function ls(r,t){let e=t,o=Ul(r.shape,t.shape);return o.length>0&&(e=$t(e,o)),P(e,r.shape)}function us(r,t,e,o){if(t==="linear")return r;if(t==="relu")return Do(r);if(t==="elu")return Kl(r);if(t==="relu6")return bu(r);if(t==="prelu")return fu(r,e);if(t==="leakyrelu")return tu(r,o);if(t==="sigmoid")return _r(r);throw new Error(`Unknown fused activation ${t}.`)}var ps=(r,t)=>!(r>0)||t==="linear";function b_({x:r,filter:t,strides:e,pad:o,dataFormat:n="NHWC",dilations:s=[1,1],dimRoundingMode:a,bias:i,activation:c="linear",preluActivationWeights:l,leakyreluAlpha:u}){if(c=c||"linear",ps(v.state.gradientDepth,c)===!1){k(n==="NHWC",()=>`Error in fused conv2d: got dataFormat of ${n} but only NHWC is currently supported for the case of gradient depth is 0 and the activation is not linear.`);let $=ko(r,t,e,o,n,s,a);return i!=null&&($=st($,i)),us($,c,l,u)}let p=S(r,"x","conv2d","float32"),m=S(t,"filter","conv2d","float32"),f=p,d=!1;p.rank===3&&(d=!0,f=P(p,[1,p.shape[0],p.shape[1],p.shape[2]])),k(f.rank===4,()=>`Error in fused conv2d: input must be rank 4, but got rank ${f.rank}.`),k(m.rank===4,()=>`Error in fused conv2d: filter must be rank 4, but got rank ${m.rank}.`),ee("fused conv2d",o,a);let g=n==="NHWC"?f.shape[3]:f.shape[1];k(m.shape[2]===g,()=>`Error in conv2d: depth of input (${g}) must match input depth for filter ${m.shape[2]}.`),k(Ne(e,s),()=>`Error in conv2D: Either strides or dilations must be 1. Got strides ${e} and dilations '${s}'`);let h=Jn(f.shape,m.shape,e,s,o,a),x;i!=null&&(x=S(i,"bias","fused conv2d"),[x]=ht(x,p),n==="NHWC"?vt(h.outShape,x.shape):(k(x.shape.length<=1,()=>`Error in fused conv2d: only supports scalar or 1-D Tensor bias for NCHW format but got the bias of rank-${x.shape.length}.`),k(x.shape.length===0||x.shape[0]===h.outChannels||x.shape[0]===1,()=>`Error in fused conv2d: bias shape (${x.shape}) is not compatible with the number of output channels (${h.outChannels})`)));let b;if(l!=null){let $=l.shape;if(k($.length<=1||$.length===3,()=>`Error in fused conv2d: only supports scalar, 1-D Tensor or 3-D Tensor PReLU activation weights but got a tensor of rank-${$.length}.`),$.length===1)k($[0]===1||$[0]===h.outChannels,()=>`Error in fused conv2d: PReLU activation weights (${$}) is not compatible with the number of output channels (${h.outChannels}).`);else if($.length===3)try{vt($,h.outShape)}catch{let A=`Error in fused conv2d: PReLU activation weights (${$}) is not compatible with the output shape of the conv2d (${h.outShape}).`;throw Error(A)}b=S(l,"prelu weights","fused conv2d")}let N=($,R)=>{k(n==="NHWC",()=>`Error in gradient of fused conv2D: got dataFormat of ${n} but only NHWC is currently supported.`);let[A,_,F,O]=R,L=cs($,F,c);k(Qn(s),()=>`Error in gradient of fused conv2D: dilation rates greater than 1 are not yet supported in gradients. Got dilations '${s}'`);let B=Gl(_.shape,L,A,e,o),M=c0(_,L,A.shape,e,o),V=[B,M];if(O!=null){let G=ls(O,L);V.push(G)}return V},w={x:f,filter:m,bias:x,preluActivationWeights:b},E={strides:e,pad:o,dataFormat:n,dilations:s,dimRoundingMode:a,activation:c,leakyreluAlpha:u};return i==null?Fe((R,A,_)=>{let F=v.runKernel(zn,w,E);return _([A,R,F]),d&&(F=P(F,[F.shape[1],F.shape[2],F.shape[3]])),{value:F,gradFunc:N}})(f,m):Fe((R,A,_,F)=>{let O=v.runKernel(zn,w,E);return F([A,R,O,_]),d&&(O=P(O,[O.shape[1],O.shape[2],O.shape[3]])),{value:O,gradFunc:N}})(f,m,x)}var l0=T({fusedConv2d_:b_});function C_(r,t,e,o,n,s=[1,1],a){let i=r;r.rank===3&&(i=P(r,[1,r.shape[0],r.shape[1],r.shape[2]]));let c=t;c.rank===3&&(c=P(t,[1,t.shape[0],t.shape[1],t.shape[2]]));let l={x:i,dy:c},u={strides:o,pad:n,dimRoundingMode:a,dilations:s,filterShape:e};return v.runKernel(ta,l,u)}var u0=T({depthwiseConv2dNativeBackpropFilter_:C_});function S_(r,t,e,o,n,s=[1,1],a){let i=t,c=!1;t.rank===3&&(c=!0,i=P(t,[1,t.shape[0],t.shape[1],t.shape[2]]));let l={dy:i,filter:e},u={strides:o,pad:n,dimRoundingMode:a,dilations:s,inputShape:r},p=v.runKernel(ea,l,u);return c?P(p,[p.shape[1],p.shape[2],p.shape[3]]):p}var p0=T({depthwiseConv2dNativeBackpropInput_:S_});function w_({x:r,filter:t,strides:e,pad:o,dataFormat:n="NHWC",dilations:s=[1,1],dimRoundingMode:a,bias:i,activation:c="linear",preluActivationWeights:l,leakyreluAlpha:u}){if(ps(v.state.gradientDepth,c)===!1){let E=bi(r,t,e,o,n,s,a);return i!=null&&(E=st(E,i)),us(E,c,l,u)}let p=S(r,"x","depthwiseConv2d","float32"),m=S(t,"filter","depthwiseConv2d","float32"),f=p,d=!1;p.rank===3&&(d=!0,f=P(p,[1,p.shape[0],p.shape[1],p.shape[2]])),k(f.rank===4,()=>`Error in fused depthwiseConv2d: input must be rank 4, but got rank ${f.rank}.`),k(m.rank===4,()=>`Error in fused depthwiseConv2d: filter must be rank 4, but got rank ${m.rank}.`),k(f.shape[3]===m.shape[2],()=>`Error in fused depthwiseConv2d: number of input channels (${f.shape[3]}) must match the inChannels dimension in filter ${m.shape[2]}.`),s==null&&(s=[1,1]),k(Ne(e,s),()=>`Error in fused depthwiseConv2d: Either strides or dilations must be 1. Got strides ${e} and dilations '${s}'`),ee("fused depthwiseConv2d",o,a);let g=Jn(f.shape,m.shape,e,s,o,a,!0),h;i!=null&&(h=S(i,"bias","fused conv2d"),[h]=ht(h,p),vt(g.outShape,h.shape));let x;l!=null&&(x=S(l,"prelu weights","fused depthwiseConv2d"));let b=(E,$)=>{k(Qn(s),()=>`Error in gradient of fused depthwiseConv2d: dilation rates greater than 1 are not yet supported. Got dilations '${s}'`);let[R,A,_,F]=$,O=cs(E,_,c),L=p0(A.shape,O,R,e,o,s,a),B=u0(A,O,R.shape,e,o,s,a);if(F!=null){let M=ls(h,O);return[L,B,M]}return[L,B]},N={x:f,filter:m,bias:h,preluActivationWeights:x},w={strides:e,pad:o,dataFormat:n,dilations:s,dimRoundingMode:a,activation:c,leakyreluAlpha:u};return i==null?Fe(($,R,A)=>{let _=v.runKernel(Wn,N,w);return A([R,$,_]),d&&(_=P(_,[_.shape[1],_.shape[2],_.shape[3]])),{value:_,gradFunc:b}})(f,m):Fe(($,R,A,_)=>{let F=v.runKernel(Wn,N,w);return _([R,$,F,A]),d&&(F=P(F,[F.shape[1],F.shape[2],F.shape[3]])),{value:F,gradFunc:b}})(f,m,h)}var m0=T({fusedDepthwiseConv2d_:w_});function N_({a:r,b:t,transposeA:e=!1,transposeB:o=!1,bias:n,activation:s="linear",preluActivationWeights:a,leakyreluAlpha:i=.2}){if(ps(v.state.gradientDepth,s)===!1){let O=Et(r,t,e,o);return n!=null&&(O=st(O,n)),us(O,s,a,i)}let c=S(r,"a","fused matMul"),l=S(t,"b","fused matMul");[c,l]=ht(c,l);let u=e?c.shape[c.rank-2]:c.shape[c.rank-1],p=o?l.shape[l.rank-1]:l.shape[l.rank-2],m=e?c.shape[c.rank-1]:c.shape[c.rank-2],f=o?l.shape[l.rank-2]:l.shape[l.rank-1],d=c.shape.slice(0,-2),g=l.shape.slice(0,-2),h=gt(d),x=gt(g);k(u===p,()=>`Error in fused matMul: inner shapes (${u}) and (${p}) of Tensors with shapes ${c.shape} and ${l.shape} and transposeA=${e} and transposeB=${o} must match.`);let N=vt(c.shape.slice(0,-2),l.shape.slice(0,-2)).concat([m,f]),w=e?P(c,[h,u,m]):P(c,[h,m,u]),E=o?P(l,[x,f,p]):P(l,[x,p,f]),$;n!=null&&($=S(n,"bias","fused matMul"),[$]=ht($,c),vt(N,$.shape));let R;a!=null&&(R=S(a,"prelu weights","fused matMul"));let A=(O,L)=>{let[B,M,V,G]=L,U=cs(P(O,V.shape),V,s),z,H;if(!e&&!o?(z=Et(U,M,!1,!0),H=Et(B,U,!0,!1)):!e&&o?(z=Et(U,M,!1,!1),H=Et(U,B,!0,!1)):e&&!o?(z=Et(M,U,!1,!0),H=Et(B,U,!1,!1)):(z=Et(M,U,!0,!0),H=Et(U,B,!0,!0)),n!=null){let j=ls(G,U);return[z,H,j]}else return[z,H]},_={a:w,b:E,bias:$,preluActivationWeights:R},F={transposeA:e,transposeB:o,activation:s,leakyreluAlpha:i};return n==null?Fe((L,B,M)=>{let V=v.runKernel(Mn,_,F);return M([L,B,V]),{value:P(V,N),gradFunc:A}})(w,E):Fe((L,B,M,V)=>{let G=v.runKernel(Mn,_,F);return V([L,B,G,M]),{value:P(G,N),gradFunc:A}})(w,E,$)}var f0=T({fusedMatMul_:N_});function T_(r){return Ec(r,.54,.46)}var d0=T({hammingWindow_:T_});function I_(r){return Ec(r,.5,.5)}var Eu=T({hannWindow_:I_});function v_(r,t,e,o=!1,n=0){let s=0,a=[];for(;s+t<=r.size;)a.push(wt(r,s,t)),s+=e;if(o)for(;s<r.size;){let i=s+t-r.size,c=Ot([wt(r,s,t-i),Fr([i],n)]);a.push(c),s+=e}return a.length===0?_o([],[0,t]):P(Ot(a),[a.length,t])}var $u=T({frame_:v_});function k_(r,t,e,o,n=Eu){o==null&&(o=Sd(t));let s=$u(r,t,e),a=q(s,n(t));return Ni(a,o)}var h0=T({stft_:k_});function E_(r,t,e,o,n="bilinear",s=0){let a=S(r,"image","cropAndResize"),i=S(t,"boxes","cropAndResize","float32"),c=S(e,"boxInd","cropAndResize","int32"),l=i.shape[0];k(a.rank===4,()=>`Error in cropAndResize: image must be rank 4,but got rank ${a.rank}.`),k(i.rank===2&&i.shape[1]===4,()=>`Error in cropAndResize: boxes must be have size [${l},4] but had shape ${i.shape}.`),k(c.rank===1&&c.shape[0]===l,()=>`Error in cropAndResize: boxInd must be have size [${l}] but had shape ${i.shape}.`),k(o.length===2,()=>`Error in cropAndResize: cropSize must be of length 2, but got length ${o.length}.`),k(o[0]>=1&&o[1]>=1,()=>`cropSize must be atleast [1,1], but was ${o}`),k(n==="bilinear"||n==="nearest",()=>`method must be bilinear or nearest, but was ${n}`);let u={image:a,boxes:i,boxInd:c},p={method:n,extrapolationValue:s,cropSize:o};return v.runKernel(Ys,u,p)}var g0=T({cropAndResize_:E_});function $_(r){let t=S(r,"image","flipLeftRight","float32");k(t.rank===4,()=>`Error in flipLeftRight: image must be rank 4,but got rank ${t.rank}.`);let e={image:t};return v.runKernel(ia,e,{})}var x0=T({flipLeftRight_:$_});function R_(r){let t=S(r,"image","grayscaleToRGB"),e=t.rank-1,o=t.shape[e];k(t.rank>=2,()=>`Error in grayscaleToRGB: images must be at least rank 2, but got rank ${t.rank}.`),k(o===1,()=>`Error in grayscaleToRGB: last dimension of a grayscale image should be size 1, but got size ${o}.`);let n=new Array(t.rank);return n.fill(1,0,e),n[e]=3,$o(t,n)}var y0=T({grayscaleToRGB_:R_});function A_(r){let t=S(r,"image","RGBToGrayscale"),e=t.rank-1,o=t.shape[e];k(t.rank>=2,()=>`Error in RGBToGrayscale: images must be at least rank 2, but got rank ${t.rank}.`),k(o===3,()=>`Error in RGBToGrayscale: last dimension of an RGB image should be size 3, but got size ${o}.`);let n=t.dtype,s=kt(t,"float32"),a=me([.2989,.587,.114]),i;switch(t.rank){case 2:i=Eo("ij,j->i",s,a);break;case 3:i=Eo("ijk,k->ij",s,a);break;case 4:i=Eo("ijkl,l->ijk",s,a);break;case 5:i=Eo("ijklm,m->ijkl",s,a);break;case 6:i=Eo("ijklmn,n->ijklm",s,a);break;default:throw new Error("Not a valid tensor rank.")}return i=Cr(i,-1),kt(i,n)}var b0=T({rgbToGrayscale_:A_});function D_(r,t,e=0,o=.5){let n=S(r,"image","rotateWithOffset","float32");k(n.rank===4,()=>`Error in rotateWithOffset: image must be rank 4,but got rank ${n.rank}.`);let s={image:n},a={radians:t,fillValue:e,center:o};return v.runKernel(ci,s,a)}var C0=T({rotateWithOffset_:D_});function ur(r,t,e,o,n,s){o==null&&(o=.5),n==null&&(n=Number.NEGATIVE_INFINITY),s==null&&(s=0);let a=r.shape[0];return e=Math.min(e,a),k(0<=o&&o<=1,()=>`iouThreshold must be in [0, 1], but was '${o}'`),k(r.rank===2,()=>`boxes must be a 2D tensor, but was of rank '${r.rank}'`),k(r.shape[1]===4,()=>`boxes must have 4 columns, but 2nd dimension was ${r.shape[1]}`),k(t.rank===1,()=>"scores must be a 1D tensor"),k(t.shape[0]===a,()=>`scores has incompatible shape with boxes. Expected ${a}, but was ${t.shape[0]}`),k(0<=s&&s<=1,()=>`softNmsSigma must be in [0, 1], but was '${s}'`),{maxOutputSize:e,iouThreshold:o,scoreThreshold:n,softNmsSigma:s}}function __(r,t,e,o=.5,n=Number.NEGATIVE_INFINITY){let s=S(r,"boxes","nonMaxSuppression","float32"),a=S(t,"scores","nonMaxSuppression","float32"),i=ur(s,a,e,o,n);e=i.maxOutputSize,o=i.iouThreshold,n=i.scoreThreshold;let c={maxOutputSize:e,iouThreshold:o,scoreThreshold:n};return v.runKernel(Sa,{boxes:s,scores:a},c)}var S0=T({nonMaxSuppression_:__});function w0(r,t,e){let o=F_(r,t,e),n=o<0?-(o+1):o;r.splice(n,0,t)}function F_(r,t,e){return P_(r,t,e||O_)}function O_(r,t){return r>t?1:r<t?-1:0}function P_(r,t,e){let o=0,n=r.length,s=0,a=!1;for(;o<n;){s=o+(n-o>>>1);let i=e(t,r[s]);i>0?o=s+1:(n=s,a=!i)}return a?o:-o-1}function Ru(r,t,e,o,n){return Nd(r,t,e,o,n,0)}function Au(r,t,e,o,n,s){return Nd(r,t,e,o,n,0,!1,s,!0)}function Du(r,t,e,o,n,s){return Nd(r,t,e,o,n,s,!0)}function Nd(r,t,e,o,n,s,a=!1,i=!1,c=!1){let l=[];for(let h=0;h<t.length;h++)t[h]>n&&l.push({score:t[h],boxIndex:h,suppressBeginIndex:0});l.sort(N0);let u=s>0?-.5/s:0,p=[],m=[];for(;p.length<e&&l.length>0;){let h=l.pop(),{score:x,boxIndex:b,suppressBeginIndex:N}=h;if(x<n)break;let w=!1;for(let E=p.length-1;E>=N;--E){let $=L_(r,b,p[E]);if($>=o){w=!0;break}if(h.score=h.score*B_(o,u,$),h.score<=n)break}h.suppressBeginIndex=p.length,w||(h.score===x?(p.push(b),m.push(h.score)):h.score>n&&w0(l,h,N0))}let f=p.length,d=e-f;i&&d>0&&(p.push(...new Array(d).fill(0)),m.push(...new Array(d).fill(0)));let g={selectedIndices:p};return a&&(g.selectedScores=m),c&&(g.validOutputs=f),g}function L_(r,t,e){let o=r.subarray(t*4,t*4+4),n=r.subarray(e*4,e*4+4),s=Math.min(o[0],o[2]),a=Math.min(o[1],o[3]),i=Math.max(o[0],o[2]),c=Math.max(o[1],o[3]),l=Math.min(n[0],n[2]),u=Math.min(n[1],n[3]),p=Math.max(n[0],n[2]),m=Math.max(n[1],n[3]),f=(i-s)*(c-a),d=(p-l)*(m-u);if(f<=0||d<=0)return 0;let g=Math.max(s,l),h=Math.max(a,u),x=Math.min(i,p),b=Math.min(c,m),N=Math.max(x-g,0)*Math.max(b-h,0);return N/(f+d-N)}function B_(r,t,e){let o=Math.exp(t*e*e);return e<=r?o:0}function N0(r,t){return r.score-t.score||r.score===t.score&&t.boxIndex-r.boxIndex}async function V_(r,t,e,o=.5,n=Number.NEGATIVE_INFINITY){let s=S(r,"boxes","nonMaxSuppressionAsync"),a=S(t,"scores","nonMaxSuppressionAsync"),i=ur(s,a,e,o,n);e=i.maxOutputSize,o=i.iouThreshold,n=i.scoreThreshold;let c=await Promise.all([s.data(),a.data()]),l=c[0],u=c[1],{selectedIndices:p}=Ru(l,u,e,o,n);return s!==r&&s.dispose(),a!==t&&a.dispose(),me(p,"int32")}var T0=V_;function M_(r,t,e,o=.5,n=Number.NEGATIVE_INFINITY,s=0){let a=S(r,"boxes","nonMaxSuppression"),i=S(t,"scores","nonMaxSuppression"),c=ur(a,i,e,o,n,s);e=c.maxOutputSize,o=c.iouThreshold,n=c.scoreThreshold,s=c.softNmsSigma;let l={boxes:a,scores:i},u={maxOutputSize:e,iouThreshold:o,scoreThreshold:n,softNmsSigma:s},p=v.runKernel(Na,l,u);return{selectedIndices:p[0],selectedScores:p[1]}}var I0=T({nonMaxSuppressionWithScore_:M_});async function z_(r,t,e,o=.5,n=Number.NEGATIVE_INFINITY,s=0){let a=S(r,"boxes","nonMaxSuppressionAsync"),i=S(t,"scores","nonMaxSuppressionAsync"),c=ur(a,i,e,o,n,s);e=c.maxOutputSize,o=c.iouThreshold,n=c.scoreThreshold,s=c.softNmsSigma;let l=await Promise.all([a.data(),i.data()]),u=l[0],p=l[1],{selectedIndices:m,selectedScores:f}=Du(u,p,e,o,n,s);return a!==r&&a.dispose(),i!==t&&i.dispose(),{selectedIndices:me(m,"int32"),selectedScores:me(f)}}var v0=z_;function W_(r,t,e,o=.5,n=Number.NEGATIVE_INFINITY,s=!1){let a=S(r,"boxes","nonMaxSuppression"),i=S(t,"scores","nonMaxSuppression"),c=ur(a,i,e,o,n,null),l=c.maxOutputSize,u=c.iouThreshold,p=c.scoreThreshold,m={boxes:a,scores:i},f={maxOutputSize:l,iouThreshold:u,scoreThreshold:p,padToMaxOutputSize:s},d=v.runKernel(wa,m,f);return{selectedIndices:d[0],validOutputs:d[1]}}var k0=T({nonMaxSuppressionPadded_:W_});async function G_(r,t,e,o=.5,n=Number.NEGATIVE_INFINITY,s=!1){let a=S(r,"boxes","nonMaxSuppressionAsync"),i=S(t,"scores","nonMaxSuppressionAsync"),c=ur(a,i,e,o,n,null),l=c.maxOutputSize,u=c.iouThreshold,p=c.scoreThreshold,[m,f]=await Promise.all([a.data(),i.data()]),{selectedIndices:d,validOutputs:g}=Au(m,f,l,u,p,s);return a!==r&&a.dispose(),i!==t&&i.dispose(),{selectedIndices:me(d,"int32"),validOutputs:ct(g,"int32")}}var E0=G_;function U_(r,t,e=!1,o=!1){let n=S(r,"images","resizeBilinear");k(n.rank===3||n.rank===4,()=>`Error in resizeBilinear: x must be rank 3 or 4, but got rank ${n.rank}.`),k(t.length===2,()=>`Error in resizeBilinear: new shape must 2D, but got shape ${t}.`),k(o===!1||e===!1,()=>"Error in resizeBilinear: If halfPixelCenters is true, alignCorners must be false.");let s=n,a=!1;n.rank===3&&(a=!0,s=P(n,[1,n.shape[0],n.shape[1],n.shape[2]]));let[]=t,i={images:s},c={alignCorners:e,halfPixelCenters:o,size:t},l=v.runKernel(La,i,c);return a?P(l,[l.shape[1],l.shape[2],l.shape[3]]):l}var $0=T({resizeBilinear_:U_});function H_(r,t,e=!1,o=!1){let n=S(r,"images","resizeNearestNeighbor");k(n.rank===3||n.rank===4,()=>`Error in resizeNearestNeighbor: x must be rank 3 or 4, but got rank ${n.rank}.`),k(t.length===2,()=>`Error in resizeNearestNeighbor: new shape must 2D, but got shape ${t}.`),k(n.dtype==="float32"||n.dtype==="int32",()=>"`images` must have `int32` or `float32` as dtype"),k(o===!1||e===!1,()=>"Error in resizeNearestNeighbor: If halfPixelCenters is true, alignCorners must be false.");let s=n,a=!1;n.rank===3&&(a=!0,s=P(n,[1,n.shape[0],n.shape[1],n.shape[2]]));let[]=t,i={images:s},c={alignCorners:e,halfPixelCenters:o,size:t},l=v.runKernel(Pa,i,c);return a?P(l,[l.shape[1],l.shape[2],l.shape[3]]):l}var R0=T({resizeNearestNeighbor_:H_});function K_(r,t="binary",e=!1,o=.5){let n=S(r,"image","threshold"),s=.2989,a=.587,i=.114,c=n.shape[0]*n.shape[1],l=q(me([o]),255),u,p,m,f;if(k(n.rank===3,()=>`Error in threshold: image must be rank 3,but got rank ${n.rank}.`),k(n.shape[2]===3||n.shape[2]===1,()=>`Error in threshold: image color channel must be equal to 3 or 1but got ${n.shape[2]}.`),k(n.dtype==="int32"||n.dtype==="float32",()=>`Error in dtype: image dtype must be int32 or float32,but got dtype ${n.dtype}.`),k(t==="otsu"||t==="binary",()=>`Method must be binary or otsu, but was ${t}`),n.shape[2]===3){[u,p,m]=oo(n,[1,1,1],-1);let h=q(u,s),x=q(p,a),b=q(m,i);f=st(st(h,x),b)}else f=r;if(t==="otsu"){let h=Wl(kt(Cu(f),"int32"),ve([]),256);l=q_(h,c)}let d=e?Ci(f,l):es(f,l);return kt(q(d,255),"int32")}function q_(r,t){let e=me([-1]),o=me([0]),n=me([0]),s,a,i,c,l,u;for(let p=0;p<r.size-1;p++){s=wt(r,0,p+1),a=wt(r,p+1),l=St($t(s),t),u=St($t(a),t);let m=$t(q(s,Ao(0,s.size)));i=St(m,$t(s));let f=Fr(a.shape,s.size),d=st(Ao(0,a.size),f),g=q(a,d);c=St($t(g),$t(a));let h=ut(i,c),x=ut(i,c),b=q(l,u);n=q(q(b,h),x);let N=es(n,o);o=Je(N,n,o),e=Je(N,me([p]),e)}return e}var A0=T({threshold_:K_});function j_(r,t,e="nearest",o="constant",n=0,s){let a=S(r,"image","transform","float32"),i=S(t,"transforms","transform","float32");k(a.rank===4,()=>`Error in transform: image must be rank 4,but got rank ${a.rank}.`),k(i.rank===2&&(i.shape[0]===a.shape[0]||i.shape[0]===1)&&i.shape[1]===8,()=>"Error in transform: Input transform should be batch x 8 or 1 x 8"),k(s==null||s.length===2,()=>`Error in transform: outputShape must be [height, width] or null, but got ${s}.`);let c={image:a,transforms:i},l={interpolation:e,fillMode:o,fillValue:n,outputShape:s};return v.runKernel(oi,c,l)}var D0=T({transform_:j_});function X_(r,t,e){let o=S(r,"a","bandPart");k(o.rank>=2,()=>`bandPart(): Rank must be at least 2, got ${o.rank}.`);let n=o.shape,[s,a]=o.shape.slice(-2),i,c;typeof t=="number"?(k(t%1===0,()=>`bandPart(): numLower must be an integer, got ${t}.`),k(t<=s,()=>`bandPart(): numLower (${t}) must not be greater than the number of rows (${s}).`),i=S(t<0?s:t,"numLower","bandPart")):(k(t.dtype==="int32",()=>"bandPart(): numLower's dtype must be an int32."),i=Je(Cc(t,0),s,ns(t,s))),typeof e=="number"?(k(e%1===0,()=>`bandPart(): numUpper must be an integer, got ${e}.`),k(e<=a,()=>`bandPart(): numUpper (${e}) must not be greater than the number of columns (${a}).`),c=S(e<0?a:e,"numUpper","bandPart")):(k(e.dtype==="int32",()=>"bandPart(): numUpper's dtype must be an int32."),c=Je(Cc(e,0),a,ns(e,a)));let l=P(Ao(0,s,1,"int32"),[-1,1]),u=Ao(0,a,1,"int32"),p=ut(l,u),m=rs(Ci(p,i),Jl(p,xe(c))),f=lr([s,a],o.dtype);return P(ke(er(P(o,[-1,s,a])).map(d=>Je(m,d,f))),n)}var _0=T({bandPart_:X_});function Y_(r){let t;if(Array.isArray(r)){t=!1,k(r!=null&&r.length>0,()=>"Gram-Schmidt process: input must not be null, undefined, or empty");let n=r[0].shape[0];for(let s=1;s<r.length;++s)k(r[s].shape[0]===n,()=>`Gram-Schmidt: Non-unique lengths found in the input vectors: (${r[s].shape[0]} vs. ${n})`)}else t=!0,r=oo(r,r.shape[0],0).map(n=>Ti(n,[0]));k(r.length<=r[0].shape[0],()=>`Gram-Schmidt: Number of vectors (${r.length}) exceeds number of dimensions (${r[0].shape[0]}).`);let e=[],o=r;for(let n=0;n<r.length;++n)e.push(v.tidy(()=>{let s=o[n];if(n>0)for(let a=0;a<n;++a){let i=q($t(q(e[a],s)),e[a]);s=ut(s,i)}return St(s,ts(s,"euclidean"))}));return t?ke(e,0):e}var F0=T({gramSchmidt_:Y_});function Z_(r,t=!1){if(k(r.rank>=2,()=>`qr() requires input tensor to have a rank >= 2, but got rank ${r.rank}`),r.rank===2)return O0(r,t);{let e=r.shape.slice(0,r.shape.length-2).reduce((c,l)=>c*l),o=er(P(r,[e,r.shape[r.shape.length-2],r.shape[r.shape.length-1]]),0),n=[],s=[];o.forEach(c=>{let[l,u]=O0(c,t);n.push(l),s.push(u)});let a=P(ke(n,0),r.shape),i=P(ke(s,0),r.shape);return[a,i]}}function O0(r,t=!1){return v.tidy(()=>{k(r.shape.length===2,()=>`qr2d() requires a 2D Tensor, but got a ${r.shape.length}D Tensor.`);let e=r.shape[0],o=r.shape[1],n=Yl(e),s=He(r),a=_o([[1]],[1,1]),i=He(a),c=e>=o?o:e;for(let l=0;l<c;++l){let u=s,p=i,m=n;[i,s,n]=v.tidy(()=>{let f=wt(s,[l,l],[e-l,1]),d=ts(f),g=wt(s,[l,l],[1,1]),h=Je(es(g,0),_o([[-1]]),_o([[1]])),x=ut(g,q(h,d)),b=St(f,x);b.shape[0]===1?i=He(a):i=Ot([a,wt(b,[1,0],[b.shape[0]-1,b.shape[1]])],0);let N=xe(St(Et(h,x),d)),w=wt(s,[l,0],[e-l,o]),E=q(N,i),$=ku(i);if(l===0)s=ut(w,Et(E,Et($,w)));else{let _=ut(w,Et(E,Et($,w)));s=Ot([wt(s,[0,0],[l,o]),_],0)}let R=ku(E),A=wt(n,[0,l],[e,n.shape[1]-l]);if(l===0)n=ut(A,Et(Et(A,i),R));else{let _=ut(A,Et(Et(A,i),R));n=Ot([wt(n,[0,0],[e,l]),_],1)}return[i,s,n]}),jt([u,p,m])}return!t&&e>o&&(n=wt(n,[0,0],[e,o]),s=wt(s,[0,0],[o,o])),[n,s]})}var P0=T({qr_:Z_});var Qt;(function(r){r[r.NONE=0]="NONE",r[r.MEAN=1]="MEAN",r[r.SUM=2]="SUM",r[r.SUM_BY_NONZERO_WEIGHTS=3]="SUM_BY_NONZERO_WEIGHTS"})(Qt||(Qt={}));function Q_(r,t,e=Qt.SUM_BY_NONZERO_WEIGHTS){let o=S(r,"losses","computeWeightedLoss"),n=null;t!=null&&(n=S(t,"weights","computeWeightedLoss"));let s=n==null?o:q(o,n);if(e===Qt.NONE)return s;if(e===Qt.SUM)return $t(s);if(e===Qt.MEAN){if(n==null)return os(s);{let a=o.size/n.size,i=St($t(s),$t(n));return a>1?St(i,ct(a)):i}}if(e===Qt.SUM_BY_NONZERO_WEIGHTS){if(n==null)return St($t(s),ct(o.size));{let a=q(n,Lr(o.shape)),i=kt($t(pu(a,ct(0))),"float32");return St($t(s),i)}}throw Error(`Unknown reduction: ${e}`)}var ye=T({computeWeightedLoss_:Q_});function J_(r,t,e,o=Qt.SUM_BY_NONZERO_WEIGHTS){let n=S(r,"labels","absoluteDifference"),s=S(t,"predictions","absoluteDifference"),a=null;e!=null&&(a=S(e,"weights","absoluteDifference")),Kt(n.shape,s.shape,"Error in absoluteDifference: ");let i=ue(ut(n,s));return ye(i,a,o)}var L0=T({absoluteDifference_:J_});function tF(r,t,e,o,n=Qt.SUM_BY_NONZERO_WEIGHTS){let s=S(r,"labels","cosineDistance"),a=S(t,"predictions","cosineDistance"),i=null;o!=null&&(i=S(o,"weights","cosineDistance")),Kt(s.shape,a.shape,"Error in cosineDistance: ");let c=ct(1),l=ut(c,$t(q(s,a),e,!0));return ye(l,i,n)}var B0=T({cosineDistance_:tF});function eF(r,t,e,o=Qt.SUM_BY_NONZERO_WEIGHTS){let n=S(r,"labels","hingeLoss"),s=S(t,"predictions","hingeLoss"),a=null;e!=null&&(a=S(e,"weights","hingeLoss")),Kt(n.shape,s.shape,"Error in hingeLoss: ");let i=ct(1);n=ut(q(ct(2),n),i);let c=Do(ut(i,q(n,s)));return ye(c,a,o)}var V0=T({hingeLoss_:eF});function rF(r,t,e,o=1,n=Qt.SUM_BY_NONZERO_WEIGHTS){let s=S(r,"labels","huberLoss"),a=S(t,"predictions","huberLoss"),i=null;e!=null&&(i=S(e,"weights","huberLoss")),Kt(s.shape,a.shape,"Error in huberLoss: ");let c=ct(o),l=ue(ut(a,s)),u=ns(l,c),p=ut(l,u),m=st(q(ct(.5),pe(u)),q(c,p));return ye(m,i,n)}var M0=T({huberLoss_:rF});function oF(r,t,e,o=1e-7,n=Qt.SUM_BY_NONZERO_WEIGHTS){let s=S(r,"labels","logLoss"),a=S(t,"predictions","logLoss"),i=null;e!=null&&(i=S(e,"weights","logLoss")),Kt(s.shape,a.shape,"Error in logLoss: ");let c=ct(1),l=ct(o),u=xe(q(s,eo(st(a,l)))),p=q(ut(c,s),eo(st(ut(c,a),l))),m=ut(u,p);return ye(m,i,n)}var z0=T({logLoss_:oF});function nF(r,t,e,o=Qt.SUM_BY_NONZERO_WEIGHTS){let n=S(r,"labels","meanSquaredError"),s=S(t,"predictions","meanSquaredError"),a=null;e!=null&&(a=S(e,"weights","meanSquaredError")),Kt(n.shape,s.shape,"Error in meanSquaredError: ");let i=Nu(n,s);return ye(i,a,o)}var W0=T({meanSquaredError_:nF});function sF(r,t){let e=S(r,"labels","sigmoidCrossEntropyWithLogits"),o=S(t,"logits","sigmoidCrossEntropyWithLogits");Kt(e.shape,o.shape,"Error in sigmoidCrossEntropyWithLogits: ");let n=Do(o),s=q(o,e),a=ru(cr(xe(ue(o))));return st(ut(n,s),a)}function aF(r,t,e,o=0,n=Qt.SUM_BY_NONZERO_WEIGHTS){let s=S(r,"multiClassLabels","sigmoidCrossEntropy"),a=S(t,"logits","sigmoidCrossEntropy"),i=null;if(e!=null&&(i=S(e,"weights","sigmoidCrossEntropy")),Kt(s.shape,a.shape,"Error in sigmoidCrossEntropy: "),o>0){let l=ct(o),u=ct(1),p=ct(.5);s=st(q(s,ut(u,l)),q(p,l))}let c=sF(s,a);return ye(c,i,n)}var G0=T({sigmoidCrossEntropy_:aF});function iF(r,t,e=-1){if(e===-1&&(e=t.rank-1),e!==t.rank-1)throw Error(`Softmax cross entropy along a non-last dimension is not yet supported. Labels / logits was rank ${t.rank} and dim was ${e}`);return Fe((n,s,a)=>{let c=su(s,[e],!0),l=ut(kt(s,"float32"),c);a([n,l]);let u=xe(q(l,n));return{value:$t(u,[e]),gradFunc:(f,d)=>{let[g,h]=d,x=Jr(f.shape,[e]);return[q(P(f,x),ut(kt(g,"float32"),cr(h))),q(P(f,x),ut(cr(h),kt(g,"float32")))]}}})(r,t)}function cF(r,t,e,o=0,n=Qt.SUM_BY_NONZERO_WEIGHTS){let s=S(r,"onehotLabels","softmaxCrossEntropy"),a=S(t,"logits","softmaxCrossEntropy"),i=null;if(e!=null&&(i=S(e,"weights","softmaxCrossEntropy")),Kt(s.shape,a.shape,"Error in softmaxCrossEntropy: "),o>0){let l=ct(o),u=ct(1),p=ct(s.shape[1]);s=st(q(s,ut(u,l)),St(l,p))}let c=iF(s,a);return ye(c,i,n)}var U0=T({softmaxCrossEntropy_:cF});function lF(r,t,e,o){let n=S(r,"indices","sparseFillEmptyRows","int32"),s=S(t,"values","sparseFillEmptyRows"),a=S(e,"denseShape","sparseFillEmptyRows","int32"),i=S(o,"defaultValue","sparseFillEmptyRows",s.dtype);if(n.rank!==2)throw new Error(`Indices should be Tensor2D but received shape
        ${n.shape}`);if(s.rank!==1)throw new Error(`Values should be Tensor1D but received shape ${s.shape}`);if(a.rank!==1)throw new Error(`Dense shape should be Tensor1D but received shape ${a.shape}`);if(i.rank!==0)throw new Error(`Default value should be a scalar but received shape ${i.shape}`);let c={indices:n,values:s,denseShape:a,defaultValue:i},l=v.runKernel(qa,c);return{outputIndices:l[0],outputValues:l[1],emptyRowIndicator:l[2],reverseIndexMap:l[3]}}var H0=T({sparseFillEmptyRows_:lF});function uF(r,t,e){let o=S(r,"inputIndices","sparseReshape","int32"),n=S(t,"inputShape","sparseReshape","int32"),s=S(e,"newShape","sparseReshape","int32");if(o.rank!==2)throw new Error(`Input indices should be Tensor2D but received shape
        ${o.shape}`);if(n.rank!==1)throw new Error(`Input shape should be Tensor1D but received shape ${n.shape}`);if(s.rank!==1)throw new Error(`New shape should be Tensor1D but received shape ${s.shape}`);let a={inputIndices:o,inputShape:n,newShape:s},i=v.runKernel(ja,a);return{outputIndices:i[0],outputShape:i[1]}}var K0=T({sparseReshape_:uF});function pF(r,t,e){let o=S(r,"data","sparseSegmentMean"),n=S(t,"indices","sparseSegmentMean","int32"),s=S(e,"segmentIds","sparseSegmentMean","int32");if(o.rank<1)throw new Error("Data should be at least 1 dimensional but received scalar");if(n.rank!==1)throw new Error(`Indices should be Tensor1D but received shape
          ${n.shape}`);if(s.rank!==1)throw new Error(`Segment ids should be Tensor1D but received shape
          ${s.shape}`);let a={data:o,indices:n,segmentIds:s};return v.runKernel(Xa,a)}var q0=T({sparseSegmentMean_:pF});function mF(r,t,e){let o=S(r,"data","sparseSegmentSum"),n=S(t,"indices","sparseSegmentSum","int32"),s=S(e,"segmentIds","sparseSegmentSum","int32");if(o.rank<1)throw new Error("Data should be at least 1 dimensional but received scalar");if(n.rank!==1)throw new Error(`Indices should be Tensor1D but received shape
         ${n.shape}`);if(s.rank!==1)throw new Error(`Segment ids should be Tensor1D but received shape
         ${s.shape}`);let a={data:o,indices:n,segmentIds:s};return v.runKernel(Ya,a)}var j0=T({sparseSegmentSum_:mF});function fF(r,t,e,o,n,s,a,i){let c=S(r,"data","stringNGrams","string");if(c.dtype!=="string")throw new Error("Data must be of datatype string");if(c.shape.length!==1)throw new Error(`Data must be a vector, saw: ${c.shape}`);let l=S(t,"dataSplits","stringNGrams");if(l.dtype!=="int32")throw new Error("Data splits must be of datatype int32");let u={separator:e,nGramWidths:o,leftPad:n,rightPad:s,padWidth:a,preserveShortSequences:i},p={data:c,dataSplits:l},m=v.runKernel(Ja,p,u);return{nGrams:m[0],nGramsSplits:m[1]}}var X0=T({stringNGrams_:fF});function dF(r,t,e=!0){let o=S(r,"input","stringSplit","string"),n=S(t,"delimiter","stringSplit","string");if(o.rank!==1)throw new Error(`Input should be Tensor1D but received shape ${o.shape}`);if(n.rank!==0)throw new Error(`Delimiter should be a scalar but received shape ${n.shape}`);let s={skipEmpty:e},a={input:o,delimiter:n},i=v.runKernel(ti,a,s);return{indices:i[0],values:i[1],shape:i[2]}}var Y0=T({stringSplit_:dF});function hF(r,t){let e=S(r,"input","stringToHashBucketFast","string"),o={numBuckets:t};if(t<=0)throw new Error("Number of buckets must be at least 1");let n={input:e};return v.runKernel(ei,n,o)}var Z0=T({stringToHashBucketFast_:hF});function gF(r,t,e,o=!0){let n=S(r,"input","staticRegexReplace","string"),s={pattern:t,rewrite:e,replaceGlobal:o};return v.runKernel(Ln,{x:n},s)}var Q0=T({staticRegexReplace_:gF});var xF={fft:wi,ifft:is,rfft:Ni,irfft:wu},yF={hammingWindow:d0,hannWindow:Eu,frame:$u,stft:h0},bF={flipLeftRight:x0,grayscaleToRGB:y0,resizeNearestNeighbor:R0,resizeBilinear:$0,rgbToGrayscale:b0,rotateWithOffset:C0,cropAndResize:g0,nonMaxSuppression:S0,nonMaxSuppressionAsync:T0,nonMaxSuppressionWithScore:I0,nonMaxSuppressionWithScoreAsync:v0,nonMaxSuppressionPadded:k0,nonMaxSuppressionPaddedAsync:E0,threshold:A0,transform:D0},CF={bandPart:_0,gramSchmidt:F0,qr:P0},SF={absoluteDifference:L0,computeWeightedLoss:ye,cosineDistance:B0,hingeLoss:V0,huberLoss:M0,logLoss:z0,meanSquaredError:W0,sigmoidCrossEntropy:G0,softmaxCrossEntropy:U0},wF={sparseFillEmptyRows:H0,sparseReshape:K0,sparseSegmentMean:q0,sparseSegmentSum:j0},NF={stringNGrams:X0,stringSplit:Y0,stringToHashBucketFast:Z0,staticRegexReplace:Q0};var TF=new Map,IF=new Map,_u=class{getClassName(){return this.constructor.className}static fromConfig(t,e){return new t(e)}},Td=class r{constructor(){this.classNameMap={}}static getMap(){return r.instance==null&&(r.instance=new r),r.instance}static register(t){r.getMap().classNameMap[t.className]=[t,t.fromConfig]}};function J0(r,t,e){k(r.className!=null,()=>"Class being registered does not have the static className property defined."),k(typeof r.className=="string",()=>"className is required to be a string, but got type "+typeof r.className),k(r.className.length>0,()=>"Class being registered has an empty-string as its className, which is disallowed."),typeof t>"u"&&(t="Custom"),typeof e>"u"&&(e=r.className);let o=e,n=t+">"+o;return Td.register(r),TF.set(n,r),IF.set(r,n),r}var Oe=class extends _u{minimize(t,e=!1,o){let{value:n,grads:s}=this.computeGradients(t,o);if(o!=null){let a=o.map(i=>({name:i.name,tensor:s[i.name]}));this.applyGradients(a)}else this.applyGradients(s);return jt(s),e?n:(n.dispose(),null)}get iterations(){return this.iterations_==null&&(this.iterations_=0),this.iterations_}incrementIterations(){this.iterations_=this.iterations+1}computeGradients(t,e){return By(t,e)}dispose(){this.iterations_!=null&&jt(this.iterations_)}async saveIterations(){return this.iterations_==null&&(this.iterations_=0),{name:"iter",tensor:ct(this.iterations_,"int32")}}async getWeights(){throw new Error("getWeights() is not implemented for this optimizer yet.")}async setWeights(t){throw new Error(`setWeights() is not implemented for this optimizer class ${this.getClassName()}`)}async extractIterations(t){return this.iterations_=(await t[0].tensor.data())[0],t.slice(1)}};Object.defineProperty(Oe,Symbol.hasInstance,{value:r=>r.minimize!=null&&r.computeGradients!=null&&r.applyGradients!=null});var Fu=class extends Oe{static get className(){return"Adadelta"}constructor(t,e,o=null){super(),this.learningRate=t,this.rho=e,this.epsilon=o,this.accumulatedGrads=[],this.accumulatedUpdates=[],o==null&&(this.epsilon=v.backend.epsilon())}applyGradients(t){(Array.isArray(t)?t.map(o=>o.name):Object.keys(t)).forEach((o,n)=>{let s=v.registeredVariables[o],a=!1;this.accumulatedGrads[n]==null&&(this.accumulatedGrads[n]={originalName:`${o}/accum_grad`,variable:dt(()=>ne(s).variable(a))}),this.accumulatedUpdates[n]==null&&(this.accumulatedUpdates[n]={originalName:`${o}/accum_var`,variable:dt(()=>ne(s).variable(a))});let i=Array.isArray(t)?t[n].tensor:t[o];if(i==null)return;let c=this.accumulatedGrads[n].variable,l=this.accumulatedUpdates[n].variable;dt(()=>{let u=st(q(c,this.rho),q(pe(i),1-this.rho)),p=q(St(_e(st(l,this.epsilon)),_e(st(c,this.epsilon))),i),m=st(q(l,this.rho),q(pe(p),1-this.rho));c.assign(u),l.assign(m);let f=st(q(p,-this.learningRate),s);s.assign(f)})}),this.incrementIterations()}dispose(){this.accumulatedUpdates!=null&&(jt(this.accumulatedGrads.map(t=>t.variable)),jt(this.accumulatedUpdates.map(t=>t.variable)))}async getWeights(){let t=[...this.accumulatedGrads,...this.accumulatedUpdates];return[await this.saveIterations()].concat(t.map(e=>({name:e.originalName,tensor:e.variable})))}async setWeights(t){t=await this.extractIterations(t);let e=t.length/2,o=!1;this.accumulatedGrads=t.slice(0,e).map(n=>({originalName:n.name,variable:n.tensor.variable(o)})),this.accumulatedUpdates=t.slice(e,e*2).map(n=>({originalName:n.name,variable:n.tensor.variable(o)}))}getConfig(){return{learningRate:this.learningRate,rho:this.rho,epsilon:this.epsilon}}static fromConfig(t,e){return new t(e.learningRate,e.rho,e.epsilon)}};var Ou=class extends Oe{static get className(){return"Adagrad"}constructor(t,e=.1){super(),this.learningRate=t,this.initialAccumulatorValue=e,this.accumulatedGrads=[]}applyGradients(t){(Array.isArray(t)?t.map(o=>o.name):Object.keys(t)).forEach((o,n)=>{let s=v.registeredVariables[o];this.accumulatedGrads[n]==null&&(this.accumulatedGrads[n]={originalName:`${o}/accumulator`,variable:dt(()=>Fr(s.shape,this.initialAccumulatorValue).variable(!1))});let a=Array.isArray(t)?t[n].tensor:t[o];if(a==null)return;let i=this.accumulatedGrads[n].variable;dt(()=>{let c=st(i,pe(a));i.assign(c);let l=st(q(St(a,_e(st(c,v.backend.epsilon()))),-this.learningRate),s);s.assign(l)})}),this.incrementIterations()}dispose(){this.accumulatedGrads!=null&&jt(this.accumulatedGrads.map(t=>t.variable))}async getWeights(){return[await this.saveIterations()].concat(this.accumulatedGrads.map(t=>({name:t.originalName,tensor:t.variable})))}async setWeights(t){t=await this.extractIterations(t);let e=!1;this.accumulatedGrads=t.map(o=>({originalName:o.name,variable:o.tensor.variable(e)}))}getConfig(){return{learningRate:this.learningRate,initialAccumulatorValue:this.initialAccumulatorValue}}static fromConfig(t,e){return new t(e.learningRate,e.initialAccumulatorValue)}};var Pu=class extends Oe{static get className(){return"Adam"}constructor(t,e,o,n=null){super(),this.learningRate=t,this.beta1=e,this.beta2=o,this.epsilon=n,this.accumulatedFirstMoment=[],this.accumulatedSecondMoment=[],dt(()=>{this.accBeta1=ct(e).variable(),this.accBeta2=ct(o).variable()}),n==null&&(this.epsilon=v.backend.epsilon())}applyGradients(t){let e=Array.isArray(t)?t.map(o=>o.name):Object.keys(t);dt(()=>{let o=ut(1,this.accBeta1),n=ut(1,this.accBeta2);e.forEach((s,a)=>{let i=v.registeredVariables[s],c=!1;this.accumulatedFirstMoment[a]==null&&(this.accumulatedFirstMoment[a]={originalName:`${s}/m`,variable:dt(()=>ne(i).variable(c))}),this.accumulatedSecondMoment[a]==null&&(this.accumulatedSecondMoment[a]={originalName:`${s}/v`,variable:dt(()=>ne(i).variable(c))});let l=Array.isArray(t)?t[a].tensor:t[s];if(l==null)return;let u=this.accumulatedFirstMoment[a].variable,p=this.accumulatedSecondMoment[a].variable,m=st(q(u,this.beta1),q(l,1-this.beta1)),f=st(q(p,this.beta2),q(pe(l),1-this.beta2)),d=St(m,o),g=St(f,n);u.assign(m),p.assign(f);let h=st(q(St(d,st(_e(g),this.epsilon)),-this.learningRate),i);i.assign(h)}),this.accBeta1.assign(q(this.accBeta1,this.beta1)),this.accBeta2.assign(q(this.accBeta2,this.beta2))}),this.incrementIterations()}dispose(){this.accBeta1.dispose(),this.accBeta2.dispose(),this.accumulatedFirstMoment!=null&&jt(this.accumulatedFirstMoment.map(t=>t.variable)),this.accumulatedSecondMoment!=null&&jt(this.accumulatedSecondMoment.map(t=>t.variable))}async getWeights(){let t=[...this.accumulatedFirstMoment,...this.accumulatedSecondMoment];return[await this.saveIterations()].concat(t.map(e=>({name:e.originalName,tensor:e.variable})))}async setWeights(t){t=await this.extractIterations(t),dt(()=>{this.accBeta1.assign(to(this.beta1,this.iterations_+1)),this.accBeta2.assign(to(this.beta2,this.iterations_+1))});let e=t.length/2,o=!1;this.accumulatedFirstMoment=t.slice(0,e).map(n=>({originalName:n.name,variable:n.tensor.variable(o)})),this.accumulatedSecondMoment=t.slice(e,e*2).map(n=>({originalName:n.name,variable:n.tensor.variable(o)}))}getConfig(){return{learningRate:this.learningRate,beta1:this.beta1,beta2:this.beta2,epsilon:this.epsilon}}static fromConfig(t,e){return new t(e.learningRate,e.beta1,e.beta2,e.epsilon)}};var Lu=class extends Oe{static get className(){return"Adamax"}constructor(t,e,o,n=null,s=0){super(),this.learningRate=t,this.beta1=e,this.beta2=o,this.epsilon=n,this.decay=s,this.accumulatedFirstMoment=[],this.accumulatedWeightedInfNorm=[],dt(()=>{this.iteration=ct(0).variable(),this.accBeta1=ct(e).variable()}),n==null&&(this.epsilon=v.backend.epsilon())}applyGradients(t){let e=Array.isArray(t)?t.map(o=>o.name):Object.keys(t);dt(()=>{let o=ut(1,this.accBeta1),n=St(-this.learningRate,st(q(this.iteration,this.decay),1));e.forEach((s,a)=>{let i=v.registeredVariables[s],c=!1;this.accumulatedFirstMoment[a]==null&&(this.accumulatedFirstMoment[a]={originalName:`${s}/m`,variable:ne(i).variable(c)}),this.accumulatedWeightedInfNorm[a]==null&&(this.accumulatedWeightedInfNorm[a]={originalName:`${s}/v`,variable:ne(i).variable(c)});let l=Array.isArray(t)?t[a].tensor:t[s];if(l==null)return;let u=this.accumulatedFirstMoment[a].variable,p=this.accumulatedWeightedInfNorm[a].variable,m=st(q(u,this.beta1),q(l,1-this.beta1)),f=q(p,this.beta2),d=ue(l),g=uu(f,d);u.assign(m),p.assign(g);let h=st(q(St(n,o),St(m,st(g,this.epsilon))),i);i.assign(h)}),this.iteration.assign(st(this.iteration,1)),this.accBeta1.assign(q(this.accBeta1,this.beta1))}),this.incrementIterations()}dispose(){this.accBeta1.dispose(),this.iteration.dispose(),this.accumulatedFirstMoment!=null&&jt(this.accumulatedFirstMoment.map(t=>t.variable)),this.accumulatedWeightedInfNorm!=null&&jt(this.accumulatedWeightedInfNorm.map(t=>t.variable))}async getWeights(){throw new Error("getWeights() is not implemented for Adamax yet.")}async setWeights(t){throw new Error("setWeights() is not implemented for Adamax yet.")}getConfig(){return{learningRate:this.learningRate,beta1:this.beta1,beta2:this.beta2,epsilon:this.epsilon,decay:this.decay}}static fromConfig(t,e){return new t(e.learningRate,e.beta1,e.beta2,e.epsilon,e.decay)}};var Ii=class extends Oe{static get className(){return"SGD"}constructor(t){super(),this.learningRate=t,this.setLearningRate(t)}applyGradients(t){(Array.isArray(t)?t.map(o=>o.name):Object.keys(t)).forEach((o,n)=>{let s=Array.isArray(t)?t[n].tensor:t[o];if(s==null)return;let a=v.registeredVariables[o];dt(()=>{let i=st(q(this.c,s),a);a.assign(i)})}),this.incrementIterations()}setLearningRate(t){this.learningRate=t,this.c!=null&&this.c.dispose(),this.c=De(ct(-t))}dispose(){this.c.dispose()}async getWeights(){return[await this.saveIterations()]}async setWeights(t){if(t=await this.extractIterations(t),t.length!==0)throw new Error("SGD optimizer does not have settable weights.")}getConfig(){return{learningRate:this.learningRate}}static fromConfig(t,e){return new t(e.learningRate)}};var Bu=class extends Ii{static get className(){return"Momentum"}constructor(t,e,o=!1){super(t),this.learningRate=t,this.momentum=e,this.useNesterov=o,this.accumulations=[],this.m=ct(this.momentum)}applyGradients(t){(Array.isArray(t)?t.map(o=>o.name):Object.keys(t)).forEach((o,n)=>{let s=v.registeredVariables[o];this.accumulations[n]==null&&(this.accumulations[n]={originalName:`${o}/momentum`,variable:dt(()=>ne(s).variable(!1))});let a=this.accumulations[n].variable,i=Array.isArray(t)?t[n].tensor:t[o];i!=null&&dt(()=>{let c,l=st(q(this.m,a),i);this.useNesterov?c=st(q(this.c,st(i,q(l,this.m))),s):c=st(q(this.c,l),s),a.assign(l),s.assign(c)})}),this.incrementIterations()}dispose(){this.m.dispose(),this.accumulations!=null&&jt(this.accumulations.map(t=>t.variable))}setMomentum(t){this.momentum=t}async getWeights(){return[await this.saveIterations()].concat(this.accumulations.map(t=>({name:t.originalName,tensor:t.variable})))}async setWeights(t){t=await this.extractIterations(t);let e=!1;this.accumulations=t.map(o=>({originalName:o.name,variable:o.tensor.variable(e)}))}getConfig(){return{learningRate:this.learningRate,momentum:this.momentum,useNesterov:this.useNesterov}}static fromConfig(t,e){return new t(e.learningRate,e.momentum,e.useNesterov)}};var Vu=class extends Oe{static get className(){return"RMSProp"}constructor(t,e=.9,o=0,n=null,s=!1){if(super(),this.learningRate=t,this.decay=e,this.momentum=o,this.epsilon=n,this.accumulatedMeanSquares=[],this.accumulatedMoments=[],this.accumulatedMeanGrads=[],this.centered=s,n==null&&(this.epsilon=v.backend.epsilon()),t==null)throw new Error("learningRate for RMSPropOptimizer must be defined.")}applyGradients(t){(Array.isArray(t)?t.map(o=>o.name):Object.keys(t)).forEach((o,n)=>{let s=v.registeredVariables[o],a=!1;this.accumulatedMeanSquares[n]==null&&(this.accumulatedMeanSquares[n]={originalName:`${o}/rms`,variable:dt(()=>ne(s).variable(a))}),this.accumulatedMoments[n]==null&&(this.accumulatedMoments[n]={originalName:`${o}/momentum`,variable:dt(()=>ne(s).variable(a))}),this.accumulatedMeanGrads[n]==null&&this.centered&&(this.accumulatedMeanGrads[n]={originalName:`${o}/mg`,variable:dt(()=>ne(s).variable(a))});let i=Array.isArray(t)?t[n].tensor:t[o];if(i==null)return;let c=this.accumulatedMeanSquares[n].variable,l=this.accumulatedMoments[n].variable;dt(()=>{let u=st(q(c,this.decay),q(pe(i),1-this.decay));if(this.centered){let p=this.accumulatedMeanGrads[n].variable,m=st(q(p,this.decay),q(i,1-this.decay)),f=St(q(i,this.learningRate),_e(ut(u,st(pe(m),this.epsilon)))),d=st(q(l,this.momentum),f);c.assign(u),p.assign(m),l.assign(d);let g=ut(s,d);s.assign(g)}else{let p=st(q(c,this.decay),q(pe(i),1-this.decay)),m=st(q(l,this.momentum),St(q(i,this.learningRate),_e(st(p,this.epsilon))));c.assign(p),l.assign(m);let f=ut(s,m);s.assign(f)}})}),this.incrementIterations()}dispose(){this.accumulatedMeanSquares!=null&&jt(this.accumulatedMeanSquares.map(t=>t.variable)),this.accumulatedMeanGrads!=null&&this.centered&&jt(this.accumulatedMeanGrads.map(t=>t.variable)),this.accumulatedMoments!=null&&jt(this.accumulatedMoments.map(t=>t.variable))}async getWeights(){let t=[...this.accumulatedMeanSquares,...this.accumulatedMoments];return this.centered&&t.push(...this.accumulatedMeanGrads),[await this.saveIterations()].concat(t.map(e=>({name:e.originalName,tensor:e.variable})))}async setWeights(t){t=await this.extractIterations(t);let e=this.centered?t.length/3:t.length/2,o=!1;this.accumulatedMeanSquares=t.slice(0,e).map(n=>({originalName:n.name,variable:n.tensor.variable(o)})),this.accumulatedMoments=t.slice(e,e*2).map(n=>({originalName:n.name,variable:n.tensor.variable(o)})),this.centered&&(this.accumulatedMeanGrads=t.slice(e*2,e*3).map(n=>({originalName:n.name,variable:n.tensor.variable(o)})))}getConfig(){return{learningRate:this.learningRate,decay:this.decay,momentum:this.momentum,epsilon:this.epsilon,centered:this.centered}}static fromConfig(t,e){return new t(e.learningRate,e.decay,e.momentum,e.epsilon,e.centered)}};var vF=[Fu,Ou,Pu,Lu,Bu,Vu,Ii];function tC(){for(let r of vF)J0(r)}var Ac={};_t(Ac,{CompositeArrayBuffer:()=>ge,browserFiles:()=>rC,browserHTTPRequest:()=>aC,concatenateArrayBuffers:()=>bx,copyModel:()=>_x,decodeWeights:()=>Rl,decodeWeightsStream:()=>Al,encodeWeights:()=>hx,fromMemory:()=>iC,fromMemorySync:()=>Rd,getLoadHandlers:()=>Nx,getModelArtifactsForJSON:()=>hi,getModelArtifactsForJSONSync:()=>rd,getModelArtifactsInfoForJSON:()=>Er,getSaveHandlers:()=>wx,getWeightSpecs:()=>lc,http:()=>zu,isHTTPScheme:()=>Mu,listModels:()=>Ax,loadWeights:()=>nC,moveModel:()=>Fx,registerLoadRouter:()=>Sx,registerSaveRouter:()=>Cx,removeModel:()=>Dx,weightsLoaderFactory:()=>Ed,withSaveHandler:()=>cC,withSaveHandlerSync:()=>lC});var kF="model",EF=".json",$F=".weights.bin";function eC(r){return new Promise(t=>setTimeout(t)).then(r)}var vi=class r{constructor(t){if(!D().getBool("IS_BROWSER"))throw new Error("browserDownloads() cannot proceed because the current environment is not a browser.");t.startsWith(r.URL_SCHEME)&&(t=t.slice(r.URL_SCHEME.length)),(t==null||t.length===0)&&(t=kF),this.modelJsonFileName=t+EF,this.weightDataFileName=t+$F}async save(t){if(typeof document>"u")throw new Error("Browser downloads are not supported in this environment since `document` is not present");let e=ge.join(t.weightData),o=window.URL.createObjectURL(new Blob([e],{type:"application/octet-stream"}));if(t.modelTopology instanceof ArrayBuffer)throw new Error("BrowserDownloads.save() does not support saving model topology in binary formats yet.");{let n=[{paths:["./"+this.weightDataFileName],weights:t.weightSpecs}],s=Dl(t,n),a=window.URL.createObjectURL(new Blob([JSON.stringify(s)],{type:"application/json"})),i=this.modelJsonAnchor==null?document.createElement("a"):this.modelJsonAnchor;if(i.download=this.modelJsonFileName,i.href=a,await eC(()=>i.dispatchEvent(new MouseEvent("click"))),t.weightData!=null){let c=this.weightDataAnchor==null?document.createElement("a"):this.weightDataAnchor;c.download=this.weightDataFileName,c.href=o,await eC(()=>c.dispatchEvent(new MouseEvent("click")))}return{modelArtifactsInfo:Er(t)}}}};vi.URL_SCHEME="downloads://";var Id=class{constructor(t){if(t==null||t.length<1)throw new Error(`When calling browserFiles, at least 1 file is required, but received ${t}`);this.jsonFile=t[0],this.weightsFiles=t.slice(1)}async load(){return new Promise((t,e)=>{let o=new FileReader;o.onload=n=>{let s=JSON.parse(n.target.result),a=s.modelTopology;if(a==null){e(new Error(`modelTopology field is missing from file ${this.jsonFile.name}`));return}if(s.weightsManifest==null){e(new Error(`weightManifest field is missing from file ${this.jsonFile.name}`));return}if(this.weightsFiles.length===0){t({modelTopology:a});return}let c=hi(s,l=>this.loadWeights(l));t(c)},o.onerror=n=>e(`Failed to read model topology and weights manifest JSON from file '${this.jsonFile.name}'. BrowserFiles supports loading Keras-style tf.Model artifacts only.`),o.readAsText(this.jsonFile)})}loadWeights(t){let e=[],o=[];for(let a of t)e.push(...a.weights),o.push(...a.paths);let n=this.checkManifestAndWeightFiles(t),s=o.map(a=>this.loadWeightsFile(a,n[a]));return Promise.all(s).then(a=>[e,a])}loadWeightsFile(t,e){return new Promise((o,n)=>{let s=new FileReader;s.onload=a=>{let i=a.target.result;o(i)},s.onerror=a=>n(`Failed to weights data from file of path '${t}'.`),s.readAsArrayBuffer(e)})}checkManifestAndWeightFiles(t){let e=[],o=this.weightsFiles.map(s=>ed(s.name)),n={};for(let s of t)s.paths.forEach(a=>{let i=ed(a);if(e.indexOf(i)!==-1)throw new Error(`Duplicate file basename found in weights manifest: '${i}'`);if(e.push(i),o.indexOf(i)===-1)throw new Error(`Weight file with basename '${i}' is not provided.`);n[a]=this.weightsFiles[o.indexOf(i)]});if(e.length!==this.weightsFiles.length)throw new Error(`Mismatch in the number of files in weights manifest (${e.length}) and the number of weight files provided (${this.weightsFiles.length}).`);return n}},RF=r=>D().getBool("IS_BROWSER")&&!Array.isArray(r)&&r.startsWith(vi.URL_SCHEME)?AF(r.slice(vi.URL_SCHEME.length)):null;ae.registerSaveRouter(RF);function AF(r="model"){return new vi(r)}function rC(r){return new Id(r)}function vd(r,t,e,o){a(r),e=e??0,o=o??1,i(e,o);let n=0,s=c=>(c.then(l=>{let u=e+ ++n/r.length*(o-e);return t(u),l}),c);function a(c){k(c!=null&&Array.isArray(c)&&c.length>0,()=>"promises must be a none empty array")}function i(c,l){k(c>=0&&c<=1,()=>`Progress fraction must be in range [0, 1], but got startFraction ${c}`),k(l>=0&&l<=1,()=>`Progress fraction must be in range [0, 1], but got endFraction ${l}`),k(l>=c,()=>`startFraction must be no more than endFraction, but got startFraction ${c} and endFraction ${l}`)}return Promise.all(r.map(s))}async function kd(r,t){t==null&&(t={});let e=t.fetchFunc==null?D().platform.fetch:t.fetchFunc,o=r.map(p=>e(p,t.requestInit,{isBinary:!0})),i=(t.onProgress==null?await Promise.all(o):await vd(o,t.onProgress,0,.5)).map(p=>p.arrayBuffer());return t.onProgress==null?await Promise.all(i):await vd(i,t.onProgress,.5,1)}function oC(r,t){var e;let o=t.fetchFunc==null?D().platform.fetch:t.fetchFunc,n=0,s;return(e=t.onProgress)===null||e===void 0||e.call(t,0),new ReadableStream({pull:async a=>{for(var i;n<r.length;){s||(s=(await o(r[n],t.requestInit,{isBinary:!0})).body.getReader());let{done:c,value:l}=await s.read();if(c){n++,s=void 0,(i=t.onProgress)===null||i===void 0||i.call(t,n/r.length);continue}a.enqueue(l);return}a.close()}})}async function nC(r,t="",e,o){return Ed(a=>kd(a,{requestInit:o}))(r,t,e)}function Ed(r){return async(t,e="",o)=>{let n=t.map(()=>!1),s={},a=o!=null?o.map(()=>!1):[],i=[];if(t.forEach((f,d)=>{let g=0;f.weights.forEach(h=>{let x="quantization"in h?h.quantization.dtype:h.dtype,b=Zr[x]*gt(h.shape),N=()=>{n[d]=!0,s[d]==null&&(s[d]=[]),s[d].push({manifestEntry:h,groupOffset:g,sizeBytes:b})};o!=null?o.forEach((w,E)=>{w===h.name&&(N(),a[E]=!0)}):N(),i.push(h.name),g+=b})}),!a.every(f=>f)){let f=o.filter((d,g)=>!a[g]);throw new Error(`Could not find weights in manifest with names: ${f.join(", ")}. 
Manifest JSON has weights with names: ${i.join(", ")}.`)}let c=n.reduce((f,d,g)=>(d&&f.push(g),f),[]),l=[];c.forEach(f=>{t[f].paths.forEach(d=>{let g=e+(e.endsWith("/")?"":"/")+d;l.push(g)})});let u=await r(l),p={},m=0;return c.forEach(f=>{let d=t[f].paths.length,g=new ge(u.slice(m,m+d));s[f].forEach(x=>{let b=g.slice(x.groupOffset,x.groupOffset+x.sizeBytes),N=Rl(b,[x.manifestEntry]);for(let w in N)p[w]=N[w]}),m+=d}),p}}var DF="application/octet-stream",_F="application/json",$c=class{constructor(t,e){if(this.DEFAULT_METHOD="POST",e==null&&(e={}),this.weightPathPrefix=e.weightPathPrefix,this.weightUrlConverter=e.weightUrlConverter,e.fetchFunc!=null?(k(typeof e.fetchFunc=="function",()=>"Must pass a function that matches the signature of `fetch` (see developer.mozilla.org/en-US/docs/Web/API/Fetch_API)"),this.fetch=e.fetchFunc):this.fetch=D().platform.fetch,k(t!=null&&t.length>0,()=>"URL path for http must not be null, undefined or empty."),Array.isArray(t)&&k(t.length===2,()=>`URL paths for http must have a length of 2, (actual length is ${t.length}).`),this.path=t,e.requestInit!=null&&e.requestInit.body!=null)throw new Error("requestInit is expected to have no pre-existing body, but has one.");this.requestInit=e.requestInit||{},this.loadOptions=e}async save(t){if(t.modelTopology instanceof ArrayBuffer)throw new Error("BrowserHTTPRequest.save() does not support saving model topology in binary formats yet.");let e=Object.assign({method:this.DEFAULT_METHOD},this.requestInit);e.body=new FormData;let o=[{paths:["./model.weights.bin"],weights:t.weightSpecs}],n=Dl(t,o);if(e.body.append("model.json",new Blob([JSON.stringify(n)],{type:_F}),"model.json"),t.weightData!=null){let a=ge.join(t.weightData);e.body.append("model.weights.bin",new Blob([a],{type:DF}),"model.weights.bin")}let s=await this.fetch(this.path,e);if(s.ok)return{modelArtifactsInfo:Er(t),responses:[s]};throw new Error(`BrowserHTTPRequest.save() failed due to HTTP response status ${s.status}.`)}async loadModelJSON(){let t=await this.fetch(this.path,this.requestInit);if(!t.ok)throw new Error(`Request to ${this.path} failed with status code ${t.status}. Please verify this URL points to the model JSON of the model to load.`);let e;try{e=await t.json()}catch{let a=`Failed to parse model JSON of response from ${this.path}.`;throw this.path.endsWith(".pb")?a+=" Your path contains a .pb file extension. Support for .pb models have been removed in TensorFlow.js 1.0 in favor of .json models. You can re-convert your Python TensorFlow model using the TensorFlow.js 1.0 conversion scripts or you can convert your.pb models with the 'pb2json'NPM script in the tensorflow/tfjs-converter repository.":a+=" Please make sure the server is serving valid JSON for this request.",new Error(a)}let o=e.modelTopology,n=e.weightsManifest;if(o==null&&n==null)throw new Error(`The JSON from HTTP path ${this.path} contains neither model topology or manifest for weights.`);return e}async load(){if(this.loadOptions.streamWeights)return this.loadStream();let t=await this.loadModelJSON();return hi(t,e=>this.loadWeights(e))}async loadStream(){let t=await this.loadModelJSON(),e=await this.getWeightUrls(t.weightsManifest),o=lc(t.weightsManifest),n=()=>oC(e,this.loadOptions);return Object.assign(Object.assign({},t),{weightSpecs:o,getWeightStream:n})}async getWeightUrls(t){let e=Array.isArray(this.path)?this.path[1]:this.path,[o,n]=FF(e),s=this.weightPathPrefix||o,a=[],i=[];for(let c of t)for(let l of c.paths)this.weightUrlConverter!=null?i.push(this.weightUrlConverter(l)):a.push(s+l+n);return this.weightUrlConverter&&a.push(...await Promise.all(i)),a}async loadWeights(t){let e=await this.getWeightUrls(t),o=lc(t),n=await kd(e,this.loadOptions);return[o,n]}};$c.URL_SCHEME_REGEX=/^https?:\/\//;function FF(r){let t=r.lastIndexOf("/"),e=r.lastIndexOf("?"),o=r.substring(0,t),n=e>t?r.substring(e):"";return[o+"/",n]}function Mu(r){return r.match($c.URL_SCHEME_REGEX)!=null}var sC=(r,t)=>{if(typeof fetch>"u"&&(t==null||t.fetchFunc==null))return null;{let e=!0;if(Array.isArray(r)?e=r.every(o=>Mu(o)):e=Mu(r),e)return zu(r,t)}return null};ae.registerSaveRouter(sC);ae.registerLoadRouter(sC);function zu(r,t){return new $c(r,t)}function aC(r,t){return zu(r,t)}var Rc=class{constructor(t){this.modelArtifacts=t}load(){return this.modelArtifacts}},Wu=class{constructor(t){this.saveHandler=t}save(t){return this.saveHandler(t)}},$d=class{constructor(t){t.load&&(this.load=()=>Promise.resolve(t.load())),t.save&&(this.save=e=>Promise.resolve(t.save(e)))}};function iC(r,t,e,o){let n=arguments;return new $d(Rd(...n))}function Rd(r,t,e,o){return arguments.length===1?r.modelTopology!=null||r.weightSpecs!=null?new Rc(r):(console.warn("Please call tf.io.fromMemory() with only one argument. The argument should be of type ModelArtifacts. The multi-argument signature of tf.io.fromMemory() has been deprecated and will be removed in a future release."),new Rc({modelTopology:r})):(console.warn("Please call tf.io.fromMemory() with only one argument. The argument should be of type ModelArtifacts. The multi-argument signature of tf.io.fromMemory() has been deprecated and will be removed in a future release."),new Rc({modelTopology:r,weightSpecs:t,weightData:e,trainingConfig:o}))}function cC(r){return new Wu(r)}function lC(r){return new Wu(r)}function OF(r,t){let e=r.shape.length,o=t.shape.length;if(e<1)throw new Error(`tf.gatherND() expects the input to be rank 1 or higher, but the rank was ${e}.`);if(o<1)throw new Error(`tf.gatherND() expects the indices to be rank 1 or higher, but the rank was ${o}.`);if(t.dtype!=="int32")throw new Error(`tf.gatherND() expects the indices to be int32 type, but the dtype was ${t.dtype}.`);if(t.shape[o-1]>e)throw new Error(`index innermost dimension length must be <= tensor rank; saw: ${t.shape[o-1]} vs. ${e}`);if(gt(r.shape)===0)throw new Error(`Requested more than 0 entries, but input is empty. Input shape: ${r.shape}.`);let n=t.shape,s=n[n.length-1],a=1;for(let p=0;p<n.length-1;++p)a*=n[p];let i=r.shape,c=n.slice();c.pop();let l=1;for(let p=s;p<e;++p)l*=i[p],c.push(i[p]);let u=[...kr(r.shape).map(p=>p/l),1].slice(0,s);return[c,a,l,u]}var ie={};_t(ie,{assertParamsValid:()=>LF,computeFlatOffset:()=>WF,computeOutShape:()=>VF,getNormalizedAxes:()=>MF,isSliceContinous:()=>zF,maskToAxes:()=>BF,parseSliceParams:()=>GF,sliceInfo:()=>UF,startForAxis:()=>xC,startIndicesWithElidedDims:()=>dC,stopForAxis:()=>yC,stopIndicesWithElidedDims:()=>hC,stridesForAxis:()=>gC,stridesWithElidedDims:()=>pC});var Ad=-2,PF=-1;function LF(r,t,e){let o=r.shape.length;k(o===t.length,()=>`Error in slice${o}D: Length of begin ${t} must match the rank of the array (${o}).`),k(o===e.length,()=>`Error in slice${o}D: Length of size ${e} must match the rank of the array (${o}).`);for(let n=0;n<o;++n)k(t[n]+e[n]<=r.shape[n],()=>`Error in slice${o}D: begin[${n}] + size[${n}] (${t[n]+e[n]}) would overflow input.shape[${n}] (${r.shape[n]})`)}function BF(r){let t=[],e=0;for(;r>0;)r&1&&t.push(e),r/=2,e++;return t}function VF(r,t,e){let o=[];for(let n=0;n<r.length;n++)o[n]=Math.ceil((t[n]-r[n])/e[n]);return o}function pC(r,t,e,o){let n=[...r];for(let s=n.length;s<o.length;s++)n.push(1);for(let s=0;s<e;s++)s===0?n[t]=1:(n.splice(t,0,1),n.pop());return n}function mC(r,t,e){return e<=r?e:e-(t-1)}function fC(r,t){let e=[];for(let o=0;o<r;o++)e.push(t+o);return e}function MF(r,t,e,o,n,s,a,i,c){let l=r.length,u=new Array(l),p=new Array(l),m=new Array(l);if(t.length&&e>0){let f=t[0],d=e+1;u=dC(a,f,d,o,r),p=hC(i,f,d,n,r),m=pC(s,f,d,r)}else for(let f=0;f<l;f++)u[f]=xC(a,o,s,r,f,c),p[f]=yC(i,n,s,r,f,c),m[f]=gC(s,f,c);return{begin:u,end:p,strides:m}}function dC(r,t,e,o,n){let s=[...n],a=fC(e,t);for(let i=0;i<s.length;i++)if(a.indexOf(i)>-1)s[i]=0;else{let c=mC(t,e,i),l=o[c];r&1<<c&&(l=0),s[i]=l}return s}function hC(r,t,e,o,n){let s=[...n],a=fC(e,t);for(let i=0;i<s.length;i++)if(a.indexOf(i)>-1)s[i]=Number.MAX_SAFE_INTEGER;else{let c=mC(t,e,i),l=o[c];r&1<<c&&(l=Number.MAX_SAFE_INTEGER),s[i]=l}for(let i=0;i<s.length;i++){let c=n[i];s[i]<0&&(s[i]+=c),s[i]=Is(0,s[i],n[i])}return s}function gC(r,t,e){let o=r[t];return(e&1<<t||o==null)&&(o=1),o}function xC(r,t,e,o,n,s){let a=t[n],i=e[n]||1;(r&1<<n||s&1<<n||a==null)&&(i>0?a=Number.MIN_SAFE_INTEGER:a=Number.MAX_SAFE_INTEGER);let c=o[n];return a<0&&(a+=c),a=Is(0,a,c-1),a}function yC(r,t,e,o,n,s){let a=t[n],i=e[n]||1;(r&1<<n||s&1<<n||a==null)&&(i>0?a=Number.MAX_SAFE_INTEGER:a=Number.MIN_SAFE_INTEGER);let c=o[n];return a<0&&(a+=c),i>0?a=Is(0,a,c):a=Is(-1,a,c-1),a}function zF(r,t,e){let o=e.length;for(let n=0;n<e.length;n++)if(e[n]>1){o=n;break}for(let n=o+1;n<e.length;n++)if(t[n]>0||e[n]!==r[n])return!1;return!0}function WF(r,t){let e=r.length>0?r[r.length-1]:1;for(let o=0;o<r.length-1;o++)e+=r[o]*t[o];return e}function GF(r,t,e){let o,n=r.shape.length;typeof t=="number"?o=[t,...new Array(n-1).fill(0)]:t.length<n?o=t.concat(new Array(n-t.length).fill(0)):o=t.slice(),o.forEach(a=>{k(a!==-1,()=>"slice() does not support negative begin indexing.")});let s;return e==null?s=new Array(n).fill(-1):typeof e=="number"?s=[e,...new Array(n-1).fill(-1)]:e.length<n?s=e.concat(new Array(n-e.length).fill(-1)):s=e,s=s.map((a,i)=>a>=0?a:(k(a===-1,()=>`Negative size values should be exactly -1 but got ${a} for the slice() size at index ${i}.`),r.shape[i]-o[i])),[o,s]}function UF(r,t,e,o,n,s,a,i,c){let l;if(o==null?(l=new Array(t.length),l.fill(1)):l=o,a!=null&&(a&a-1)!==0)throw new Error("Multiple ellipses in slice is not allowed.");let u=!1,p={dims:l.length,numAddAxisAfterEllipsis:0,begin:t.slice(),end:e.slice(),strides:l.slice(),beginMask:n,endMask:s,ellipsisMask:a,newAxisMask:i,shrinkAxisMask:c};for(let N=0;N<p.dims;N++)u&&(1<<N&i)!==0&&p.numAddAxisAfterEllipsis++,1<<N&a&&(u=!0);u||(p.ellipsisMask|=1<<p.dims,p.dims++);let m={dims:r.length,beginMask:0,endMask:0,beginValid:!1,endValid:!1};HF(p,m);let f=!0,d=!0,g=!0,h=[],x=[];for(let N=0;N<r.length;++N){if(m.strides[N]===0)throw Error(`strides[${N}] must be non-zero`);let w=!!(m.shrinkAxisMask&1<<N),E=r[N];if(E===-1){h.push(w?1:-1);continue}let $=[m.beginMask&1<<N,m.endMask&1<<N],R=[m.strides[N]>0?0:-1,m.strides[N]>0?E:E-1];if(w&&m.strides[N]<=0)throw Error("only stride 1 allowed on non-range indexing.");g=g&&m.strides[N]===1;let A=!!(m.beginMask&1<<N&&m.endMask&1<<N);if(m.beginValid&&m.endValid){if(w){let L=m.begin[N]<0?E+m.begin[N]:m.begin[N];if(m.begin[N]=L,m.end[N]=m.begin[N]+1,L<0||L>=E)throw Error(`slice index ${m.begin[N]} of dimension ${N} out of bounds.`)}else m.begin[N]=uC(m.begin[N],0,m.strides[N],E,$,R),m.end[N]=uC(m.end[N],1,m.strides[N],E,$,R);let O=m.strides[N]===1&&m.begin[N]===0&&m.end[N]===E;f=f&&O,d=d&&(N===0&&m.strides[N]===1||O)}else f=f&&m.strides[N]===1&&A,d=d&&(N===0&&m.strides[N]===1||A);let _,F=!1;if(m.beginValid&&m.endValid?(_=m.end[N]-m.begin[N],F=!0):w?(_=1,F=!0):A&&E>=0&&(m.strides[N]<0?_=-E:_=E,F=!0),F){let O;_===0||_<0!=m.strides[N]<0?O=0:O=Math.trunc(_/m.strides[N])+(_%m.strides[N]!==0?1:0),h.push(O)}else h.push(-1)}for(let N=0;N<m.finalShapeGatherIndices.length;++N){let w=m.finalShapeGatherIndices[N];w>=0?x.push(h[w]):w===Ad&&x.push(1)}return{finalShapeSparse:x.filter((N,w)=>m.finalShapeGatherIndices[w]!==Ad),finalShape:x,isIdentity:f,sliceDim0:d,isSimpleSlice:g,begin:m.begin,end:m.end,strides:m.strides}}function HF(r,t){t.beginMask=0,t.endMask=0,t.shrinkAxisMask=0;let e=0;t.beginValid=r.begin!=null,t.endValid=r.end!=null,t.begin=new Array(t.dims),t.end=new Array(t.dims),t.strides=new Array(t.dims),t.finalShapeGatherIndices=[],t.finalShapeGatherIndicesSparse=[],t.inputShapeGatherIndicesSparse=new Array(t.dims);for(let o=0;o<r.dims;o++)if(1<<o&r.ellipsisMask){let n=Math.min(t.dims-(r.dims-o)+1+r.numAddAxisAfterEllipsis,t.dims);for(;e<n;e++)t.begin[e]=0,t.end[e]=0,t.strides[e]=1,t.beginMask|=1<<e,t.endMask|=1<<e,t.finalShapeGatherIndices.push(e),t.finalShapeGatherIndicesSparse.push(-1),t.inputShapeGatherIndicesSparse[e]=o}else if(1<<o&r.newAxisMask)t.finalShapeGatherIndices.push(Ad),t.finalShapeGatherIndicesSparse.push(-1);else{if(e===t.begin.length)throw Error(`Index out of range using input dim ${e}; input has only ${t.dims} dims, ${t.begin.length}.`);r.begin!=null&&(t.begin[e]=r.begin[o]),r.end!=null&&(t.end[e]=r.end[o]),t.strides[e]=r.strides[o],r.beginMask&1<<o&&(t.beginMask|=1<<e),r.endMask&1<<o&&(t.endMask|=1<<e),r.shrinkAxisMask&1<<o?(t.finalShapeGatherIndices.push(PF),t.finalShapeGatherIndicesSparse.push(-1),t.shrinkAxisMask|=1<<e):(t.finalShapeGatherIndices.push(e),t.finalShapeGatherIndicesSparse.push(o)),t.inputShapeGatherIndicesSparse[e]=o,e++}}function uC(r,t,e,o,n,s){if(n[t])return e>0?s[t]:s[t+1&1];{let a=r<0?o+r:r;return a<s[0]?s[0]:a>s[1]?s[1]:a}}var KF=typeof requestAnimationFrame<"u"?requestAnimationFrame:typeof setImmediate<"u"?setImmediate:r=>r();function Dd(){return new Promise(r=>KF(()=>r()))}var I={};_t(I,{ERF_A1:()=>lO,ERF_A2:()=>uO,ERF_A3:()=>pO,ERF_A4:()=>mO,ERF_A5:()=>fO,ERF_P:()=>cO,PARALLELIZE_THRESHOLD:()=>Gu,RowPartitionType:()=>Vr,SELU_SCALE:()=>iO,SELU_SCALEALPHA:()=>aO,applyActivation:()=>us,assertAndGetBroadcastShape:()=>vt,assertAxesAreInnerMostDims:()=>VR,assertParamsConsistent:()=>qF,assignToTypedArray:()=>bO,axesAreInnerMostDims:()=>md,calculateShapes:()=>jD,checkEinsumDimSizes:()=>IO,checkPadOnDimRoundingMode:()=>ee,combineLocations:()=>$y,combineRaggedTensorToTensorShapes:()=>XF,complexWithEvenIndex:()=>gO,complexWithOddIndex:()=>xO,computeConv2DInfo:()=>Jn,computeConv3DInfo:()=>Xx,computeDefaultPad:()=>pd,computeDilation2DInfo:()=>L2,computeOptimalWindowSize:()=>JF,computeOutAndReduceShapes:()=>BR,computeOutShape:()=>jF,computePool2DInfo:()=>ud,computePool3DInfo:()=>B2,convertConv2DDataFormat:()=>Yx,decodeEinsumEquation:()=>NO,eitherStridesOrDilationsAreOne:()=>Ne,expandShapeToKeepDim:()=>Jr,exponent:()=>SO,exponents:()=>CO,fromStringArrayToUint8:()=>KO,fromUint8ToStringArray:()=>HO,getAxesPermutation:()=>MR,getBroadcastDims:()=>Ty,getComplexWithIndex:()=>yO,getEinsumComputePath:()=>vO,getEinsumPermutation:()=>TO,getFusedBiasGradient:()=>ls,getFusedDyActivation:()=>cs,getImageCenter:()=>tO,getInnerMostAxes:()=>WR,getPermuted:()=>rO,getRaggedRank:()=>ZF,getReductionAxes:()=>Ul,getReshaped:()=>eO,getReshapedPermuted:()=>oO,getRowPartitionTypesHelper:()=>YF,getSliceBeginCoords:()=>nO,getSliceSize:()=>sO,getSparseFillEmptyRowsIndicesDenseShapeMismatch:()=>RO,getSparseFillEmptyRowsNegativeIndexErrorMessage:()=>AO,getSparseFillEmptyRowsOutOfRangeIndexErrorMessage:()=>DO,getSparseReshapeEmptyTensorZeroOutputDimErrorMessage:()=>OO,getSparseReshapeInputOutputMismatchErrorMessage:()=>LO,getSparseReshapeInputOutputMultipleErrorMessage:()=>PO,getSparseReshapeMultipleNegativeOneOutputDimErrorMessage:()=>_O,getSparseReshapeNegativeOutputDimErrorMessage:()=>FO,getSparseSegmentReductionIndicesOutOfRangeErrorMessage:()=>zO,getSparseSegmentReductionNegativeSegmentIdsErrorMessage:()=>BO,getSparseSegmentReductionNonIncreasingSegmentIdsErrorMessage:()=>VO,getSparseSegmentReductionSegmentIdOutOfRangeErrorMessage:()=>MO,getUndoAxesPermutation:()=>zR,isIdentityPermutation:()=>kO,log:()=>$$,mergeRealAndImagArrays:()=>dO,prepareAndValidate:()=>OF,prepareSplitSize:()=>$O,segment_util:()=>Fd,shouldFuse:()=>ps,slice_util:()=>ie,splitRealAndImagArrays:()=>hO,stridesOrDilationsArePositive:()=>Ar,tupleValuesAreOne:()=>Qn,upcastType:()=>te,validateDefaultValueShape:()=>QF,validateInput:()=>kc,validateUpdateShape:()=>Zb,warn:()=>Xr});function qF(r,t){let e=r[0].length;r.forEach((n,s)=>{k(n.length===e,()=>`Error in concat${e}D: rank of tensors[${s}] must be the same as the rank of the rest (${e})`)}),k(t>=0&&t<e,()=>`Error in concat${e}D: axis must be between 0 and ${e-1}.`);let o=r[0];r.forEach((n,s)=>{for(let a=0;a<e;a++)k(a===t||n[a]===o[a],()=>`Error in concat${e}D: Shape of tensors[${s}] (${n}) does not match the shape of the rest (${o}) along the non-concatenated axis ${s}.`)})}function jF(r,t){let e=r[0].slice();for(let o=1;o<r.length;o++)e[t]+=r[o][t];return e}var Vr;(function(r){r[r.FIRST_DIM_SIZE=0]="FIRST_DIM_SIZE",r[r.VALUE_ROWIDS=1]="VALUE_ROWIDS",r[r.ROW_LENGTHS=2]="ROW_LENGTHS",r[r.ROW_SPLITS=3]="ROW_SPLITS",r[r.ROW_LIMITS=4]="ROW_LIMITS",r[r.ROW_STARTS=5]="ROW_STARTS"})(Vr||(Vr={}));function XF(r,t,e){let o=new Array;if(e==null&&t==null)return o;if(t==null)for(;o.length<r+e.length;)o.push(-1);else o=t.slice();if(e==null)return o;if(r+e.length!==o.length)throw new Error(`rt input.shape and shape=${t} are incompatible: rt input.rank = ${r+e.length}, but shape.rank = ${o.length}`);for(let n=1;n<e.length;++n){let s=e[n],a=o[o.length-e.length+n],i=o[a];if(s>=0)if(i>=0){if(i!==s)throw new Error(`rt input.shape and shape=${t} are incompatible: rt input.shape[${n+r}] = ${s} but shape[${n+r}] = ${i}`)}else o[a]=s}return o}function YF(r){let t={FIRST_DIM_SIZE:Vr.FIRST_DIM_SIZE,VALUE_ROWIDS:Vr.VALUE_ROWIDS,ROW_LENGTHS:Vr.ROW_LENGTHS,ROW_SPLITS:Vr.ROW_SPLITS,ROW_LIMITS:Vr.ROW_LIMITS,ROW_STARTS:Vr.ROW_STARTS},e=[];for(let o of r)if(o in t)e.push(t[o]);else break;return e}function ZF(r){return r.length===0?0:r[0]===Vr.FIRST_DIM_SIZE?r.length-1:r.length}function QF(r,t){if(r==null||t==null)return;let e=r.length,o=t.length;if(e>=o)throw new Error(`defaultValue.shape=${r} and ragged tensor flatValues.shape=${t}, are incompatible: defaultValue.rank = ${e} must be less than ragged tensor input flatValues.rank = ${o})`);for(let n=0;n<Math.min(e,o-1);++n){let s=r[n],a=t[n+1];if(s>=0&&a>=0&&s!==1&&s!==a)throw new Error(`defaultValue.shape=${r}, and ragged tensor input flatValues.shape=${t} are incompatible: defaultValue.shape[${n-r.length}] = ${s} but ragged tensor input.flatValues.shape[${n-r.length}] = ${a}`)}}var Gu=30;function JF(r){return r<=Gu?r:$s(r,Math.floor(Math.sqrt(r)))}function tO(r,t,e){let o=e*(typeof r=="number"?r:r[0]),n=t*(typeof r=="number"?r:r[1]);return[o,n]}function eO(r,t,e,o=!0){let n=[];if(o)n=n.concat(t.slice(0)),n.push(r[0]/e),n=n.concat(r.slice(1));else{n=n.concat(r[0]);let s=t.length;for(let a=0;a<s;++a)n=n.concat([r[a+1]/t[a],t[a]]);n=n.concat(r.slice(s+1))}return n}function rO(r,t,e=!0){let o=[];if(e){o.push(t);for(let n=t+1;n<r;++n)n<=2*t?(o.push(n),o.push(n-(t+1))):o.push(n)}else{let n=[],s=[];for(let a=1;a<r;++a)a>=t*2+1||a%2===1?s.push(a):n.push(a);o.push(...n),o.push(0),o.push(...s)}return o}function oO(r,t,e,o=!0){let n=[];o?n.push(r[0]/e):n.push(r[0]*e);for(let s=1;s<r.length;++s)s<=t.length?o?n.push(t[s-1]*r[s]):n.push(r[s]/t[s-1]):n.push(r[s]);return n}function nO(r,t){let e=[0];for(let o=0;o<t;++o)e.push(r[o][0]);return e}function sO(r,t,e){let o=r.slice(0,1);for(let n=0;n<e;++n)o.push(r[n+1]-t[n][0]-t[n][1]);return o}var aO=1.7580993408473768,iO=1.0507009873554805;var cO=.3275911,lO=.254829592,uO=-.284496736,pO=1.421413741,mO=-1.453152027,fO=1.061405429;function dO(r,t){if(r.length!==t.length)throw new Error(`Cannot merge real and imag arrays of different lengths. real:${r.length}, imag: ${t.length}.`);let e=new Float32Array(r.length*2);for(let o=0;o<e.length;o+=2)e[o]=r[o/2],e[o+1]=t[o/2];return e}function hO(r){let t=new Float32Array(r.length/2),e=new Float32Array(r.length/2);for(let o=0;o<r.length;o+=2)t[o/2]=r[o],e[o/2]=r[o+1];return{real:t,imag:e}}function gO(r){let t=Math.ceil(r.length/4),e=new Float32Array(t),o=new Float32Array(t);for(let n=0;n<r.length;n+=4)e[Math.floor(n/4)]=r[n],o[Math.floor(n/4)]=r[n+1];return{real:e,imag:o}}function xO(r){let t=Math.floor(r.length/4),e=new Float32Array(t),o=new Float32Array(t);for(let n=2;n<r.length;n+=4)e[Math.floor(n/4)]=r[n],o[Math.floor(n/4)]=r[n+1];return{real:e,imag:o}}function yO(r,t){let e=r[t*2],o=r[t*2+1];return{real:e,imag:o}}function bO(r,t,e,o){r[o*2]=t,r[o*2+1]=e}function CO(r,t){let e=new Float32Array(r/2),o=new Float32Array(r/2);for(let n=0;n<Math.ceil(r/2);n++){let s=(t?2:-2)*Math.PI*(n/r);e[n]=Math.cos(s),o[n]=Math.sin(s)}return{real:e,imag:o}}function SO(r,t,e){let o=(e?2:-2)*Math.PI*(r/t),n=Math.cos(o),s=Math.sin(o);return{real:n,imag:s}}var _d="->",wO=/->/g,bC=",",CC="...";function NO(r,t){r=r.replace(/\s/g,"");let e=(r.length-r.replace(wO,"").length)/_d.length;if(e<1)throw new Error("Equations without an arrow are not supported.");if(e>1)throw new Error(`Equation must contain exactly one arrow ("${_d}").`);let[o,n]=r.split(_d);k(o.indexOf(CC)===-1,()=>`The ellipsis notation ("${CC}") is not supported yet.`);let s=o.split(bC),a=s.length;if(t!==a)throw new Error(`Expected ${a} input tensors, received ${t}`);if(a>2)throw new Error("Support for more than 2 input tensors is not implemented yet.");let i=[];for(let m=0;m<n.length;++m){let f=n[m];if(!s.some(d=>d.indexOf(f)!==-1))throw new Error(`Output subscripts contain the label ${f} not present in the input subscripts.`);i.indexOf(f)===-1&&i.push(f)}for(let m=0;m<o.length;++m){let f=o[m];i.indexOf(f)===-1&&f!==bC&&i.push(f)}let c=new Array(s.length);for(let m=0;m<a;++m){if(new Set(s[m].split("")).size!==s[m].length)throw new Error(`Found duplicate axes in input component ${s[m]}. Support for duplicate axes in input is not implemented yet.`);c[m]=[];for(let f=0;f<s[m].length;++f)c[m].push(i.indexOf(s[m][f]))}let l=i.length,u=n.length,p=[];for(let m=u;m<l;++m)p.push(m);return{allDims:i,summedDims:p,idDims:c}}function TO(r,t){let e=new Array(r);e.fill(-1);for(let n=0;n<t.length;++n)e[t[n]]=n;let o=[];for(let n=0;n<r;++n)e[n]===-1&&o.push(n);return e=e.filter(n=>n!==-1),{permutationIndices:e,expandDims:o}}function IO(r,t,e){let o=new Array(r);for(let n=0;n<e.length;++n){let s=e[n].shape;for(let a=0;a<t[n].length;++a)o[t[n][a]]===void 0?o[t[n][a]]=s[a]:k(o[t[n][a]]===s[a],()=>`Expected dimension ${o[t[n][a]]} at axis ${a} of input shaped ${JSON.stringify(s)}, but got dimension ${s[a]}`)}}function vO(r,t){let e=r,o=[],n=0;r.length===0&&e.push(-1),n=r.length+1;for(let a=0;a<n;++a)o.push([]);let s=[];for(let a=0;a<e.length;++a){let i=e[a],c=EO(t,i);for(let l of c)s.indexOf(l)===-1&&(o[a].push(l),s.push(l))}return{path:e,steps:o}}function kO(r){return r.every((t,e)=>t===e)}function EO(r,t){let e=[];for(let o=0;o<r.length;++o)(r[o].length===0||r[o].indexOf(t)!==-1||t===-1)&&e.push(o);return e}function $O(r,t,e=0){let o=[];if(typeof t=="number")k(r.shape[e]%t===0,()=>"Number of splits must evenly divide the axis."),o=new Array(t).fill(r.shape[e]/t);else{let n=t.reduce((a,i)=>(i===-1&&(a+=1),a),0);k(n<=1,()=>"There should be only one negative value in split array.");let s=t.indexOf(-1);if(s!==-1){let a=t.reduce((i,c)=>c>0?i+c:i);t[s]=r.shape[e]-a}k(r.shape[e]===t.reduce((a,i)=>a+i),()=>"The sum of sizes must match the size of the axis dimension."),o=t}return o}function RO(r){return`Received SparseTensor with denseShape[0] = 0 but
  indices.shape[0] = ${r}`}function AO(r,t){return`indices(${r}, 0) is invalid: ${t} < 0`}function DO(r,t,e){return`indices(${r}, 0) is invalid: ${t} >= ${e}`}function _O(r,t){return`only one output dimension may be -1, not both ${r} and ${t}`}function FO(r,t){return`size ${r} must be non-negative, not ${t}`}function OO(){return"reshape cannot infer the missing input size for an empty tensor unless all specified input sizes are non-zero"}function PO(r,t){let e=gt(r),o=gt(t);return`Input to reshape is a SparseTensor with ${e}
  dense values, but the requested shape requires a multiple of ${o}. inputShape=${r} outputShape= ${t}`}function LO(r,t){let e=gt(r),o=gt(t);return`Input to reshape is a tensor with ${e} dense values, but the requested shape has ${o}. inputShape=${r} outputShape=${t}`}function BO(){return"segment ids must be >= 0"}function VO(){return"segment ids are not increasing"}function MO(r,t){return`Segment id ${r} out of range [0, ${t}), possibly because segmentIds input is not sorted.`}function zO(r,t,e){return`Bad: indices[${r}] == ${t} out of range [0, ${e})`}var Fd={};_t(Fd,{collectGatherOpShapeInfo:()=>UO,computeOutShape:()=>GO,segOpComputeOptimalWindowSize:()=>WO});function WO(r,t){let e=!1,o;for(r<=Gu?(o=r,e=!0):o=$s(r,Math.floor(Math.sqrt(r)));!e;)o>t||o===r?e=!0:o=$s(r,o+1);return o}function GO(r,t,e){let o=[],n=r.length;for(let s=0;s<n;s++)s!==t?o.push(r[s]):o.push(e);return o}function UO(r,t,e,o){let n=t.shape.length,s=r.shape.length;if(o!==0&&(o<-n||o>n))throw new Error(`Expect batchDims in the range of [-${n}, ${n}], but got ${o}`);if(o<0&&(o+=n),o>s)throw new Error(`batchDims (${o}) must be less than rank(x) (
    ${s}).`);if(e<o)throw new Error(`batchDims (${o}) must be less than or equal to axis (${e}).`);for(let p=0;p<o;++p)if(r.shape[p]!==t.shape[p])throw new Error(`x.shape[${p}]: ${r.shape[p]} should be equal to indices.shape[${p}]: ${t.shape[p]}.`);let a=r.shape[e],i=[],c=1,l=1,u=1;for(let p=0;p<o;++p)i.push(r.shape[p]),c*=r.shape[p];for(let p=o;p<e;p++)i.push(r.shape[p]),l*=r.shape[p];for(let p=o;p<n;p++)i.push(t.shape[p]);for(let p=e+1;p<s;p++)i.push(r.shape[p]),u*=r.shape[p];return{batchSize:c,sliceSize:u,outerSize:l,dimSize:a,outputShape:i}}function HO(r){try{return r.map(t=>fi(t))}catch(t){throw new Error(`Failed to decode encoded string bytes into utf-8, error: ${t}`)}}function KO(r){return r.map(t=>mi(t))}var be={};_t(be,{nonMaxSuppressionV3Impl:()=>Ru,nonMaxSuppressionV4Impl:()=>Au,nonMaxSuppressionV5Impl:()=>Du,whereImpl:()=>Iu});tC();function W(r,t){Array.isArray(r)||(r=[r]),r.forEach(e=>{e!=null&&y.assert(e.dtype!=="complex64",()=>`${t} does not support complex64 tensors in the CPU backend.`)})}var qO=be.whereImpl,Dc=class r extends qr{nextDataId(){return r.nextDataId++}constructor(){super(),this.blockSize=48,this.firstUse=!0,this.data=new Go(this,ir())}write(t,e,o){this.firstUse&&(this.firstUse=!1,D().get("IS_NODE")&&I.warn(`
============================
Hi, looks like you are running TensorFlow.js in Node.js. To speed things up dramatically, install our node backend, visit github.com/tensorflow/tfjs-node for more details. 
============================`));let n={id:this.nextDataId()};return this.data.set(n,{values:t,dtype:o,refCount:1}),n}makeTensorInfo(t,e,o){let n;if(e==="string"&&o!=null&&o.length>0&&y.isString(o[0])){let s=o.map(a=>y.encodeString(a));n=this.write(s,t,e)}else n=this.write(o,t,e);return{dataId:n,shape:t,dtype:e}}refCount(t){return this.data.has(t)?this.data.get(t).refCount:0}incRef(t){let e=this.data.get(t);e.refCount++}decRef(t){if(this.data.has(t)){let e=this.data.get(t);e.refCount--}}move(t,e,o,n,s){this.data.set(t,{values:e,dtype:n,refCount:s})}numDataIds(){return this.data.numDataIds()}async read(t){return this.readSync(t)}readSync(t){let{dtype:e,complexTensorInfos:o}=this.data.get(t);if(e==="complex64"){let n=this.readSync(o.real.dataId),s=this.readSync(o.imag.dataId);return I.mergeRealAndImagArrays(n,s)}return y.convertBackendValuesAndArrayBuffer(this.data.get(t).values,e)}bufferSync(t){let e=this.readSync(t.dataId);if(t.dtype==="string")try{let o=e.map(n=>y.decodeString(n));return rt(t.shape,t.dtype,o)}catch{throw new Error("Failed to decode encoded string bytes into utf-8")}return rt(t.shape,t.dtype,e)}makeOutput(t,e,o){return ir().makeTensorFromTensorInfo(this.makeTensorInfo(e,o,t),this)}disposeData(t,e=!1){if(this.data.has(t)){if(this.data.get(t).refCount--,!e&&this.data.get(t).refCount>0)return!1;let{complexTensorInfos:o}=this.data.get(t);o!=null&&(this.disposeData(o.real.dataId,!0),this.disposeData(o.imag.dataId,!0)),this.data.delete(t)}return!0}disposeIntermediateTensorInfo(t){this.disposeData(t.dataId)}async time(t){let e=y.now();return t(),{kernelMs:y.now()-e}}memory(){return{unreliable:!0,reasons:["The reported memory is an upper bound. Due to automatic garbage collection, the true allocated memory may be less."]}}where(t){W([t],"where");let e=this.readSync(t.dataId);return qO(t.shape,e)}dispose(){}floatPrecision(){return 32}epsilon(){return super.epsilon()}};Dc.nextDataId=0;var ph={};_t(ph,{addImpl:()=>Ld,bincountImpl:()=>$i,bincountReduceImpl:()=>Uu,bitwiseAndImpl:()=>Bd,castImpl:()=>Pd,ceilImpl:()=>Vd,concatImpl:()=>Hu,equalImpl:()=>Md,expImpl:()=>Wd,expm1Impl:()=>Ud,floorDivImpl:()=>Kd,floorImpl:()=>Hd,gatherNdImpl:()=>Ku,gatherV2Impl:()=>qu,greaterEqualImpl:()=>jd,greaterImpl:()=>qd,lessEqualImpl:()=>Yd,lessImpl:()=>Xd,linSpaceImpl:()=>ju,logImpl:()=>Zd,maxImpl:()=>Xu,maximumImpl:()=>Qd,minimumImpl:()=>Jd,multiplyImpl:()=>_c,negImpl:()=>th,notEqualImpl:()=>eh,prodImpl:()=>rh,raggedGatherImpl:()=>Yu,raggedRangeImpl:()=>Zu,raggedTensorToTensorImpl:()=>Qu,rangeImpl:()=>Ju,rsqrtImpl:()=>nh,scatterImpl:()=>Sr,sigmoidImpl:()=>QC,simpleAbsImpl:()=>Od,sliceImpl:()=>ah,sparseFillEmptyRowsImpl:()=>tp,sparseReshapeImpl:()=>ep,sparseSegmentReductionImpl:()=>Ai,sqrtImpl:()=>eS,squaredDifferenceImpl:()=>ih,staticRegexReplaceImpl:()=>ch,stridedSliceImpl:()=>rp,stringNGramsImpl:()=>op,stringSplitImpl:()=>np,stringToHashBucketFastImpl:()=>sp,subImpl:()=>uh,tileImpl:()=>ap,topKImpl:()=>ip,transposeImpl:()=>Ri,uniqueImpl:()=>cp});function Od(r){let t=new Float32Array(r.length);for(let e=0;e<r.length;++e)t[e]=Math.abs(r[e]);return t}var jO=r=>{let{x:t}=r.inputs,e=r.backend;W(t,"abs");let o=new Float32Array(y.sizeFromShape(t.shape)),n=e.data.get(t.dataId).values;return o=Od(n),e.makeOutput(o,t.shape,t.dtype)},wC={kernelName:"Abs",backendName:"cpu",kernelFunc:jO};function xt(r){return(t,e,o,n,s)=>{let a=I.assertAndGetBroadcastShape(t,e),i=a.length,c=y.computeStrides(a),l=y.sizeFromShape(a),u=y.getTypedArrayFromDType(s,l),p=t.length,m=e.length,f=y.computeStrides(t),d=y.computeStrides(e),g=I.getBroadcastDims(t,a),h=I.getBroadcastDims(e,a);if(g.length+h.length===0)for(let x=0;x<u.length;++x)u[x]=r(o[x%o.length],n[x%n.length]);else for(let x=0;x<u.length;++x){let b=y.indexToLoc(x,i,c),N=b.slice(-p);g.forEach(R=>N[R]=0);let w=y.locToIndex(N,p,f),E=b.slice(-m);h.forEach(R=>E[R]=0);let $=y.locToIndex(E,m,d);u[x]=r(o[w],n[$])}return[u,a]}}function se(r){let{inputs:t,backend:e}=r,{real:o,imag:n}=t,s=e.data.get(o.dataId).values,a=e.data.get(n.dataId).values,i=e.makeTensorInfo(o.shape,"complex64"),c=e.data.get(i.dataId);return c.complexTensorInfos={real:e.makeTensorInfo(o.shape,"float32",s),imag:e.makeTensorInfo(n.shape,"float32",a)},i}var NC={kernelName:Ms,backendName:"cpu",kernelFunc:se};function ki(r,t,e="float32"){if(e==="complex64"){let n=ki(r,t,"float32"),s=ki(r,t,"float32");return se({inputs:{real:n,imag:s},backend:r})}let o=y.makeZerosTypedArray(y.sizeFromShape(t),e);return r.makeTensorInfo(t,e,o)}function Ce(r){let{inputs:t,backend:e}=r,{x:o}=t;return e.incRef(o.dataId),{dataId:o.dataId,shape:o.shape,dtype:o.dtype}}var TC={kernelName:xo,backendName:"cpu",kernelFunc:Ce};function pr(r){let{inputs:t,backend:e}=r,{input:o}=t,n=e.data.get(o.dataId).complexTensorInfos.real,s=e.data.get(n.dataId).values;return e.makeTensorInfo(n.shape,n.dtype,s)}var IC={kernelName:Fa,backendName:"cpu",kernelFunc:pr};function Pd(r,t,e,o){if(o==="int32"){let n=Int32Array.from(r);return[t,"int32",n]}if(o==="bool"){let n=y.toTypedArray([0],e),[s,a]=xt((i,c)=>i!==c?1:0)(t,[],r,n,"bool");return[a,"bool",s]}throw new Error(`Error in Cast: failed to cast ${e} to ${o}`)}function mr(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{dtype:s}=o;if(s==="complex64"){if(n.dtype==="complex64")return Ce({inputs:{x:n},backend:e});let u=ki(e,n.shape,n.dtype),p=mr({inputs:{x:n},backend:e,attrs:{dtype:"float32"}}),m=se({inputs:{real:p,imag:u},backend:e});return e.disposeIntermediateTensorInfo(u),e.disposeIntermediateTensorInfo(p),m}if(n.dtype==="complex64"){let u=pr({inputs:{input:n},backend:e}),p=mr({inputs:{x:u},backend:e,attrs:{dtype:s}});return e.disposeIntermediateTensorInfo(u),p}if(!y.hasEncodingLoss(n.dtype,s)){let u=Ce({inputs:{x:n},backend:e});return{dataId:u.dataId,shape:u.shape,dtype:s}}let a=e.data.get(n.dataId).values,[i,c,l]=Pd(a,n.shape,n.dtype,s);return e.makeTensorInfo(i,c,l)}var vC={kernelName:go,backendName:"cpu",kernelFunc:mr};function Nt(r,t,e,o){return e==null?({inputs:n,backend:s})=>{let{a,b:i}=n,c=s;W([a,i],r);let l=c.data.get(a.dataId).values,u=c.data.get(i.dataId).values,p=a.dtype==="string"?I.fromUint8ToStringArray(l):l,m=a.dtype==="string"?I.fromUint8ToStringArray(u):u,f=o||a.dtype,[d,g]=t(a.shape,i.shape,p,m,f);return c.makeTensorInfo(g,f,d)}:({inputs:n,backend:s})=>{let{a,b:i}=n,c=s;if(a.dtype==="complex64"||i.dtype==="complex64"){let l=mr({inputs:{x:a},backend:c,attrs:{dtype:"complex64"}}),u=c.data.get(l.dataId),p=u.complexTensorInfos.real,m=u.complexTensorInfos.imag,f=c.data.get(p.dataId).values,d=c.data.get(m.dataId).values,g=mr({inputs:{x:i},backend:c,attrs:{dtype:"complex64"}}),h=c.data.get(g.dataId),x=h.complexTensorInfos.real,b=h.complexTensorInfos.imag,N=c.data.get(x.dataId).values,w=c.data.get(b.dataId).values,[E,$,R]=e(a.shape,i.shape,f,d,N,w),A=c.makeTensorInfo(R,"float32",E),_=c.makeTensorInfo(R,"float32",$),F=se({inputs:{real:A,imag:_},backend:c});return c.disposeIntermediateTensorInfo(l),c.disposeIntermediateTensorInfo(g),c.disposeIntermediateTensorInfo(A),c.disposeIntermediateTensorInfo(_),F}else{let l=c.data.get(a.dataId).values,u=c.data.get(i.dataId).values,p=o||a.dtype,[m,f]=t(a.shape,i.shape,l,u,p);return c.makeTensorInfo(f,p,m)}}}function Ei(r){return(t,e,o,n,s,a)=>{let i=I.assertAndGetBroadcastShape(t,e),c=y.sizeFromShape(i),l=i.length,u=y.computeStrides(i),p=y.getTypedArrayFromDType("float32",c),m=y.getTypedArrayFromDType("float32",c),f=I.getBroadcastDims(t,i),d=I.getBroadcastDims(e,i),g=I.mergeRealAndImagArrays(o,n),h=I.mergeRealAndImagArrays(s,a),x=t.length,b=y.computeStrides(t),N=e.length,w=y.computeStrides(e);if(f.length+d.length===0)for(let E=0;E<p.length;E++){let $=E%g.length,R=E%h.length,A=r(g[$*2],g[$*2+1],h[R*2],h[R*2+1]);p[E]=A.real,m[E]=A.imag}else for(let E=0;E<p.length;E++){let $=y.indexToLoc(E,l,u),R=$.slice(-x);f.forEach(L=>R[L]=0);let A=y.locToIndex(R,x,b),_=$.slice(-N);d.forEach(L=>_[L]=0);let F=y.locToIndex(_,N,w),O=r(g[A*2],g[A*2+1],h[F*2],h[F*2+1]);p[E]=O.real,m[E]=O.imag}return[p,m,i]}}var Ld=xt(((r,t)=>r+t)),XO=Ei(((r,t,e,o)=>({real:r+e,imag:t+o}))),Mr=Nt("Add",Ld,XO),kC={kernelName:"Add",backendName:"cpu",kernelFunc:Mr};function $i(r,t,e,o,n){let s=y.sizeFromShape(o),a=y.makeZerosTypedArray(n,e);for(let i=0;i<r.length;i++){let c=r[i];if(c<0)throw new Error("Input x must be non-negative!");c>=n||(s>0?a[c]+=t[i]:a[c]+=1)}return a}function Uu(r,t,e,o=!1){let n=r.shape[0],s=r.shape[1],a=rt([n,e],t.dtype);for(let i=0;i<n;i++)for(let c=0;c<s;c++){let l=r.get(i,c);if(l<0)throw new Error("Input x must be non-negative!");l>=e||(o?a.set(1,i,l):t.size>0?a.set(a.get(i,l)+t.get(i,c),i,l):a.set(a.get(i,l)+1,i,l))}return a}var Bd=xt(((r,t)=>r&t)),YO=Nt(tn,Bd),EC={kernelName:tn,backendName:"cpu",kernelFunc:YO};function ce(r){return(t,e,o)=>{let n=y.getArrayFromDType(e,t.length);for(let s=0;s<t.length;++s)n[s]=r(t[s],o);return n}}function it(r,t,e){let o=ce(t);return Pe(r,o,e)}function Pe(r,t,e){return({inputs:o,attrs:n,backend:s})=>{let{x:a}=o;W(a,r);let i=s,c=i.data.get(a.dataId).values,l;if(a.dtype==="string"){if(!Array.isArray(c))throw new Error("String tensor's value was not an instance of Array");l=I.fromUint8ToStringArray(c)}else l=c;let u=e||a.dtype,p=t(l,u,n);return i.makeTensorInfo(a.shape,u,p)}}var Vd=ce(r=>Math.ceil(r)),ZO=Pe(en,Vd),$C={kernelName:en,backendName:"cpu",kernelFunc:ZO};function Hu(r,t,e,o){let n=y.getArrayFromDType(e,y.sizeFromShape(t));if(o&&e!=="string"){let s=0;r.forEach(a=>{let i=y.sizeFromShape(a.shape);n.set(a.vals,s),s+=i})}else{let s=0;r.forEach(a=>{let i=e==="string"?I.fromUint8ToStringArray(a.vals):a.vals,c=0;for(let l=0;l<a.shape[0];++l){let u=l*t[1]+s;for(let p=0;p<a.shape[1];++p)n[u+p]=i[c++]}s+=a.shape[1]})}return n}var Md=xt((r,t)=>r===t?1:0),zd=Nt(sn,Md,null,"bool"),RC={kernelName:sn,backendName:"cpu",kernelFunc:zd};var Wd=ce(r=>Math.exp(r)),Gd=Pe("Exp",Wd,"float32"),AC={kernelName:"Exp",backendName:"cpu",kernelFunc:Gd};var Ud=ce(r=>Math.expm1(r)),QO=Pe(an,Ud),DC={kernelName:an,backendName:"cpu",kernelFunc:QO};var Hd=ce(r=>Math.floor(r)),JO=Pe(cn,Hd),_C={kernelName:cn,backendName:"cpu",kernelFunc:JO};var Kd=xt((r,t)=>Math.floor(r/t)),tP=Nt(ln,Kd,null,"int32"),FC={kernelName:ln,backendName:"cpu",kernelFunc:tP};function Ku(r,t,e,o,n,s,a,i,c){let l=rt([o,s],e);for(let u=0;u<o;u++){let p=[],m=0;for(let f=0;f<n;f++){let d=r[u*n+f];m+=d*a[f],p.push(d)}if(m<0||m>=c/s)throw new Error(`Invalid indices: ${p} does not index into ${i}`);for(let f=0;f<s;f++)l.values[u*s+f]=t.get(...t.indexToLoc(m*s+f))}return l}function qu(r,t,e){let o=rt(e,r.dtype);for(let n=0;n<o.size;++n){let a=o.indexToLoc(n).slice(),i=a[0],c=a[2],l=t.locToIndex([i,c]);a[2]=t.values[l];let u=r.locToIndex(a);0<=u&&u<r.values.length&&(o.values[n]=r.values[u])}return o}var qd=xt((r,t)=>r>t?1:0),eP=Nt(un,qd,null,"bool"),OC={kernelName:un,backendName:"cpu",kernelFunc:eP};var jd=xt((r,t)=>r>=t?1:0),rP=Nt(pn,jd,null,"bool"),PC={kernelName:pn,backendName:"cpu",kernelFunc:rP};var Xd=xt((r,t)=>r<t?1:0),oP=Nt(hn,Xd,null,"bool"),LC={kernelName:hn,backendName:"cpu",kernelFunc:oP};var Yd=xt((r,t)=>r<=t?1:0),nP=Nt(gn,Yd,null,"bool"),BC={kernelName:gn,backendName:"cpu",kernelFunc:nP};function ju(r,t,e){let o=(t-r)/(e-1),n=y.makeZerosTypedArray(e,"float32");n[0]=r;for(let s=1;s<n.length;s++)n[s]=n[s-1]+o;return n}var Zd=ce(r=>Math.log(r)),sP=Pe("Log",Zd),VC={kernelName:"Log",backendName:"cpu",kernelFunc:sP};function Xu(r,t,e,o){let n=y.getTypedArrayFromDType(o,y.sizeFromShape(e));for(let s=0;s<n.length;++s){let a=s*t,i=r[a];for(let c=0;c<t;++c){let l=r[a+c];(Number.isNaN(l)||l>i)&&(i=l)}n[s]=i}return n}var Qd=xt(((r,t)=>Math.max(r,t))),aP=Nt(Sn,Qd),MC={kernelName:Sn,backendName:"cpu",kernelFunc:aP};var Jd=xt(((r,t)=>Math.min(r,t))),iP=Nt(wn,Jd),zC={kernelName:wn,backendName:"cpu",kernelFunc:iP};var _c=xt(((r,t)=>r*t)),cP=Ei(((r,t,e,o)=>({real:r*e-t*o,imag:r*o+t*e}))),ms=Nt(Nn,_c,cP),WC={kernelName:Nn,backendName:"cpu",kernelFunc:ms};function th(r,t,e){let o=y.createScalarValue(-1,e);return _c([],t,o,r,e)}function lP(r){let{inputs:t,backend:e}=r,{x:o}=t;W(o,"neg");let n=e.data.get(o.dataId).values,[s,a]=th(n,o.shape,o.dtype);return e.makeTensorInfo(a,o.dtype,s)}var GC={kernelName:"Neg",backendName:"cpu",kernelFunc:lP};var eh=xt(((r,t)=>r!==t?1:0)),uP=Nt(Tn,eh,null,"bool"),UC={kernelName:Tn,backendName:"cpu",kernelFunc:uP};function Ri(r,t,e,o,n){let s=t.length,a=y.sizeFromShape(t),i=y.computeStrides(t),c=y.computeStrides(n),l=y.getTypedArrayFromDType(e,y.sizeFromShape(n));for(let u=0;u<a;++u){let p=y.indexToLoc(u,s,i),m=new Array(p.length);for(let d=0;d<m.length;d++)m[d]=p[o[d]];let f=y.locToIndex(m,s,c);l[f]=r[u]}return l}function zt(r){let{inputs:t,attrs:e,backend:o}=r,{x:n}=t,{perm:s}=e;W(n,"transpose");let a=n.shape.length,i=new Array(a);for(let p=0;p<i.length;p++)i[p]=n.shape[s[p]];let c=o.data.get(n.dataId).values,l=Ri(c,n.shape,n.dtype,s,i);return{dataId:o.write(l,i,n.dtype),shape:i,dtype:n.dtype}}var HC={kernelName:bo,backendName:"cpu",kernelFunc:zt};function rh(r,t,e,o){let[n,s]=I.computeOutAndReduceShapes(r,o),a=te(t,"int32"),i=y.makeZerosTypedArray(y.sizeFromShape(n),a),c=y.sizeFromShape(s);for(let l=0;l<i.length;++l){let u=l*c,p=1;for(let m=0;m<c;++m)p*=e[u+m];i[l]=p}return{outVals:i,outShape:n,outDtype:a}}function pP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o;W(n,"prod");let i=n.shape.length,c=y.parseAxisParam(s,n.shape),l=I.getAxesPermutation(c,i),u=c,p=n,m=[];l!=null&&(p=zt({inputs:{x:n},backend:e,attrs:{perm:l}}),m.push(p),u=I.getInnerMostAxes(u.length,i));let f=e.data.get(p.dataId).values,{outVals:d,outShape:g,outDtype:h}=rh(p.shape,p.dtype,f,u),x=g;return a&&(x=I.expandShapeToKeepDim(g,c)),m.forEach(b=>e.disposeIntermediateTensorInfo(b)),e.makeTensorInfo(x,h,d)}var KC={kernelName:$a,backendName:"cpu",kernelFunc:pP};function mP(r,t,e){r.forEach((o,n)=>{if(o<0||o>=e){let s=y.indexToLoc(n,t.length,y.computeStrides(t)).join(",");throw new Error(`indices[${s}] = ${o} is not in [0, ${e})`)}})}function fP(r,t){for(let e=0;e<r.length;++e){let o=r[e],n=e===r.length-1?t:r[e+1].length;if(o.length===0)throw new Error("Ragged splits may not be empty");if(o[0]<0)throw new Error("Ragged splits must be non-negative");if(o[o.length-1]>n)throw new Error("Ragged splits must not point past values");for(let s=1;s<o.length;++s)if(o[s-1]>o[s])throw new Error("Ragged splits must be sorted in ascending order")}}function dP(r,t,e,o){let n=[],s=0,a=t.length-1+e.length,i=new Array(a).fill(null).map(()=>[0]);fP(e,o);let c=1;for(let l=0;l<t.length-1;++l){c*=t[l];let u=t[l+1];for(let p=1;p<c+1;++p)i[l].push(p*u)}for(let l=0;l<r.length;++l){let u=r[l],p=r[l]+1;for(let m=0;m<e.length;++m){let f=e[m],d=m+t.length-1;if(d>=0){let g=i[d],h=g[g.length-1]-f[u];for(let x=u;x<p;++x)i[d].push(f[x+1]+h)}u=f[u],p=f[p]}p!==u&&(n.push([u,p]),s+=p-u)}return{outSplits:i,valueSlices:n,numValues:s}}function hP(r){let t=[];for(let e=0;e<r.length;++e){let o=r[e].length,n=y.getArrayFromDType("int32",o);t.push(n),r[e].forEach((s,a)=>n[a]=s)}return t}function qC(r,t){let e=r.slice(0,t);for(;e.length<t;)e.push(1);for(let o=t;o<r.length;o++)e[t-1]*=r[o];return e}function gP(r,t,e,o,n,s){let a=qC(t,2)[1],i=qC(s,2)[1],c=0;for(let l of e)for(let u=l[0];u<l[1];++u){for(let p=0;p<o;++p)n[c*i+p]=r[u*a+p];++c}}function xP(r,t,e,o,n){let s=t.slice();s[0]=n;let a=y.getArrayFromDType(e,y.sizeFromShape(s)),i=r.length,c=i===0?0:i/t[0];return gP(r,t,o,c,a,s),[a,s]}function Yu(r,t,e,o,n,s,a,i){if(r.length===0)throw new Error("paramsNestedSplits must be non empty");if(t[0].length===0)throw new Error("Split tensors must not be scalars");let c=t[0][0]-1;if(mP(s,a,c),o.length===0)throw new Error("params.rank must be nonzero");let l=o[0],{outSplits:u,valueSlices:p,numValues:m}=dP(s,a,r,l),f=hP(u),d=xP(e,o,n,p,m);return[f,d[0],d[1]]}var jC=2147483647;function Zu(r,t,e,o,n,s,a){if(t.length>1)throw new Error("starts must be a scalar or vector");if(n.length>1)throw new Error("limits must be a scalar or vector");if(a.length>1)throw new Error("deltas must be a scalar or vector");let i=t.length===0,c=n.length===0,l=a.length===0,u=[];i||u.push(t[0]),c||u.push(n[0]),l||u.push(a[0]);for(let h=1;h<u.length;++h)if(u[h]!==u[h-1])throw new Error("starts, limits, and deltas must have the same shape");let p=u.length===0?1:u[0],m=y.getArrayFromDType("int32",p+1);m[0]=0;for(let h=0;h<p;++h){let x=i?r[0]:r[h],b=c?o[0]:o[h],N=l?s[0]:s[h];if(N===0)throw new Error("Requires delta != 0");let w;if(N>0&&b<x||N<0&&b>x)w=0;else if(w=Math.ceil(Math.abs((b-x)/N)),w>jC)throw new Error(`Requires ((limit - start) / delta) <= ${jC}`);m[h+1]=m[h]+w}let f=m[p],d=y.getArrayFromDType(e,f),g=0;for(let h=0;h<p;++h){let x=m[h+1]-m[h],b=i?r[0]:r[h],N=l?s[0]:s[h];for(let w=0;w<x;++w)d[g++]=b,b+=N}return[m,d]}var fr=I.RowPartitionType,oh=class r{constructor(t,e,o,n,s,a,i,c,l,u){this.shape=t,this.shapeShape=e,this.values=o,this.valuesShape=n,this.valuesDType=s,this.defaultValue=a,this.defaultValueShape=i,this.rowPartitionValues=c,this.rowPartitionValuesShapes=l,this.rowPartitionTypes=I.getRowPartitionTypesHelper(u),this.raggedRank=I.getRaggedRank(this.rowPartitionTypes)}getRowPartitionTypeByDimension(t){return this.rowPartitionTypes[0]===fr.FIRST_DIM_SIZE?this.rowPartitionTypes[t+1]:this.rowPartitionTypes[t]}getRowPartitionTensor(t){return this.rowPartitionTypes[0]===fr.FIRST_DIM_SIZE?this.rowPartitionValues[t+1]:this.rowPartitionValues[t]}getMaxWidth(t){let e=this.getRowPartitionTensor(t-1);switch(this.getRowPartitionTypeByDimension(t-1)){case fr.VALUE_ROWIDS:return r.getMaxWidthValueRowID(e);case fr.ROW_SPLITS:return r.getMaxWidthRowSplit(e);default:throw new Error(`Cannot handle partition type ${fr[this.getRowPartitionTypeByDimension(t-1)]}`)}}static getMaxWidthRowSplit(t){let e=t.length;if(e===0||e===1)return 0;let o=0;for(let n=0;n<e-1;++n){let s=t[n+1]-t[n];s>o&&(o=s)}return o}static getMaxWidthValueRowID(t){let e=t.length;if(e===0)return 0;let o=0,n=t[0],s=0;for(let a=1;a<e;++a){let i=t[a];i!==n&&(n=i,s=Math.max(a-o,s),o=a)}return Math.max(e-o,s)}tensorShapeFromTensor(t,e,o=!0){if(e.length===0){if(t[0]===-1)return[];throw new Error("The only valid scalar shape tensor is the fully unknown shape specified as -1.")}return YC(t,o)}calculateOutputSize(t){let e=this.valuesShape,o=this.defaultValueShape;I.validateDefaultValueShape(o,e);let n=this.tensorShapeFromTensor(this.shape,this.shapeShape),a=I.combineRaggedTensorToTensorShapes(this.raggedRank,n,e);a[0]<0&&(a[0]=t);for(let i=1;i<=this.raggedRank;++i)a[i]<0&&(a[i]=this.getMaxWidth(i));return a}calculateFirstParentOutputIndex(t,e,o){let n=Math.min(t,o),s=[],a=0;for(let i=0;i<n;++i,a+=e)s.push(a);for(let i=n;i<t;++i)s.push(-1);return y.assert(s.length===t,()=>"Final length of result must be equal to firstDimension."),s}calculateOutputIndexRowSplit(t,e,o,n){let s=t.length,a=[];for(let i=0;i<s-1;++i){let c=t[i+1]-t[i],l=Math.min(n,c),u=e[i];u===-1&&(l=0);for(let p=0;p<l;++p)a.push(u),u+=o;for(let p=0;p<c-l;++p)a.push(-1)}if(s>0&&a.length!==t[s-1])throw new Error("Invalid row split size.");return a}calculateOutputIndexValueRowID(t,e,o,n){let s=t.length,a=[];if(s===0)return[];let i=0,c=t[0];if(c>=e.length)throw new Error(`Got currentValueRowId=${c}, which is not less than ${e.length}`);let l=e[c];a.push(l);for(let u=1;u<s;++u){let p=t[u];if(p===c)l>=0&&(++i,i<n?l+=o:l=-1);else{if(i=0,c=p,p>=e.length)throw new Error(`Got nextValueRowId=${p} which is not less than ${e.length}`);l=e[p]}a.push(l)}if(a.length!==t.length)throw new Error("Invalid row ids.");return a}calculateOutputIndex(t,e,o,n){let s=this.getRowPartitionTensor(t),a=this.getRowPartitionTypeByDimension(t);switch(a){case fr.VALUE_ROWIDS:return this.calculateOutputIndexValueRowID(s,e,o,n);case fr.ROW_SPLITS:if(s.length-1>e.length)throw new Error(`Row partition size is greater than output size: ${s.length-1} > ${e.length}`);return this.calculateOutputIndexRowSplit(s,e,o,n);default:throw new Error(`Unsupported partition type: ${fr[a]}`)}}getFirstDimensionSize(){let t=this.rowPartitionValues[0];if(this.rowPartitionTypes.length===0)throw new Error("No row_partition_types given.");let e=this.rowPartitionTypes[0];switch(e){case fr.FIRST_DIM_SIZE:return t[0];case fr.VALUE_ROWIDS:throw new Error("Cannot handle VALUE_ROWIDS in first dimension.");case fr.ROW_SPLITS:return this.rowPartitionValuesShapes[0][0]-1;default:throw new Error(`Cannot handle type ${fr[e]}`)}}compute(){if(this.rowPartitionValues[0].length<=0)throw new Error("Invalid first partition input. Tensor requires at least one element.");let e=this.getFirstDimensionSize(),o=this.calculateOutputSize(e),n=new Array(this.raggedRank+1);n[n.length-1]=1;for(let c=n.length-2;c>=0;--c)n[c]=n[c+1]*o[c+1];let s=YC(o,!1),a=y.getArrayFromDType(this.valuesDType,y.sizeFromShape(s));if(n[0]*o[0]>0){let c=this.calculateFirstParentOutputIndex(e,n[0],o[0]);for(let l=1;l<=this.raggedRank;++l)c=this.calculateOutputIndex(l-1,c,n[l],o[l]);this.setOutput(this.raggedRank,c,a,s)}return[s,a]}setOutput(t,e,o,n){if(o.length===0)return;let s=this.values,a=o,i=n.slice();i=i.slice(t+1);let c=y.sizeFromShape(i),l=e.length,u=this.defaultValue;if(u.length!==c&&u.length!==1){let d=this.defaultValueShape;dt(()=>{let g=P(u,d);u=vo(g,i).dataSync()})}let p=0,m=0,f=0;for(let d=0;d<=l;++d){let g=d<l?e[d]:-1;if(g===f){++f;continue}if(m<f){let h=s.subarray(p*c),x=a.subarray(m*c),b=(f-m)*c;XC(x,h,b)}if(d>=l){let h=o.length;g=Math.floor(h/c)}if(g>f)if(this.defaultValue.length===1)a.subarray(f*c,g*c).fill(this.defaultValue[0]),f=g;else for(;g>f;){let h=a.slice(f*c);XC(h,u,c),++f}g<0?(p=d+1,m=f):(p=d,m=f,f=m+1)}}};function XC(r,t,e){for(let o=0;o<e;o++)r[o]=t[o]}function YC(r,t){let e=[];for(let o of r){if(o<0){if(!t)throw new Error(`Dimension ${o} must be >= 0`);if(o<-1)throw new Error(`Dimension ${o} must be >= -1`);o=-1}e.push(o)}return e}function Qu(r,t,e,o,n,s,a,i,c,l){return new oh(r,t,e,o,n,s,a,i,c,l).compute()}function Ju(r,t,e,o){let n=r===t,s=r<t&&e<0,a=t<r&&e>1;if(n||s||a)return y.makeZerosTypedArray(0,o);let i=Math.abs(Math.ceil((t-r)/e)),c=y.makeZerosTypedArray(i,o);t<r&&e===1&&(e=-1),c[0]=r;for(let l=1;l<c.length;l++)c[l]=c[l-1]+e;return c}var nh=ce(r=>1/Math.sqrt(r)),yP=Pe($n,nh),ZC={kernelName:$n,backendName:"cpu",kernelFunc:yP};function Sr(r,t,e,o,n,s,a,i,c,l){let u=[o/n,n],p=r.values,m=t.values;if(o===0)return rt(e,t.dtype);let f=c instanceof It?c:rt(u,t.dtype);typeof c=="string"||typeof c=="number"?f.values.fill(c):typeof c=="boolean"&&f.values.fill(+c);for(let d=0;d<s;d++){let g=[],h=0;for(let x=0;x<a;x++){let b=p[d*a+x];g.push(b),h+=b*i[x]}if(h<0||h>=o/n)throw new Error(`Invalid indices: ${g} does not index into ${e}`);for(let x=0;x<n;x++)l?f.values[h*n+x]+=m[d*n+x]:f.values[h*n+x]=t.rank===0?m[0]:m[d*n+x]}return f}var QC=ce(r=>1/(1+Math.exp(-r))),sh=it(_n,r=>1/(1+Math.exp(-r))),JC={kernelName:_n,backendName:"cpu",kernelFunc:sh};function ah(r,t,e,o,n){let s=ie.isSliceContinous(o,t,e),a=y.sizeFromShape(e),i=y.computeStrides(o);if(s){let p=ie.computeFlatOffset(t,i);return n==="string"?r.slice(p,p+a):r.subarray(p,p+a)}let c=n==="string"?I.fromUint8ToStringArray(r):r,l=rt(o,n,c),u=rt(e,n);for(let p=0;p<u.size;++p){let m=u.indexToLoc(p),f=m.map((d,g)=>d+t[g]);u.set(l.get(...f),...m)}return n==="string"?I.fromStringArrayToUint8(u.values):u.values}function dr(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{begin:s,size:a}=o;W(n,"slice");let[i,c]=ie.parseSliceParams(n,s,a);ie.assertParamsValid(n,i,c);let l=e.data.get(n.dataId).values,u=ah(l,i,c,n.shape,n.dtype);return e.makeTensorInfo(c,n.dtype,u)}var tS={kernelName:Ga,backendName:"cpu",kernelFunc:dr};function tp(r,t,e,o,n,s,a){let i=t[0],c=s[0],l=new Array(c),u=new Array(i),p=t[1];if(c===0){if(i!==0)throw new Error(I.getSparseFillEmptyRowsIndicesDenseShapeMismatch(i));let h=y.getArrayFromDType(e,0),x=y.getArrayFromDType(n,0);return[h,[0,p],x,l,u]}let m=!0,f=0,d=new Array(c).fill(0);for(let h=0;h<i;++h){let x=r[h*p];if(x<0)throw new Error(I.getSparseFillEmptyRowsNegativeIndexErrorMessage(h,x));if(x>=c)throw new Error(I.getSparseFillEmptyRowsOutOfRangeIndexErrorMessage(h,x,c));++d[x],m=m&&x>=f,f=x}let g=!0;for(let h=0;h<c;++h){let x=d[h]===0;l[h]=x,g=g&&!x,d[h]=Math.max(d[h],1),h>0&&(d[h]+=d[h-1])}if(g&&m){let h=r,x=o;for(let b=0;b<i;++b)u[b]=b;return[h,[i,p],x,l,u]}else{let h=d[c-1],x=y.getArrayFromDType(e,h*p),b=y.getArrayFromDType(n,h),N=new Array(c).fill(0);for(let w=0;w<i;++w){let E=r[w*p],$=N[E],R=(E===0?0:d[E-1])+$;N[E]++;for(let A=0;A<p;++A)x[R*p+A]=r[w*p+A];b[R]=o[w],u[w]=R}for(let w=0;w<c;++w)if(N[w]===0){let $=w===0?0:d[w-1];x[$*p+0]=w;for(let R=1;R<p;++R)x[$*p+R]=0;b[$]=a}return[x,[h,p],b,l,u]}}function ep(r,t,e,o,n){let s=y.sizeFromShape(o),a=t[0],i=n.length,c=[],l=1,u=-1;for(let h=0;h<i;++h){let x=n[h];if(x===-1){if(u!==-1)throw new Error(I.getSparseReshapeMultipleNegativeOneOutputDimErrorMessage(u,h));u=h,c.push(1)}else{if(x<0)throw new Error(I.getSparseReshapeNegativeOutputDimErrorMessage(h,x));l*=x,c.push(x)}}if(u!==-1){if(l<=0)throw new Error(I.getSparseReshapeEmptyTensorZeroOutputDimErrorMessage());let h=Math.trunc(s/l);if(l*h!==s)throw new Error(I.getSparseReshapeInputOutputMultipleErrorMessage(o,c));c[u]=h}if(y.sizeFromShape(c)!==s)throw new Error(I.getSparseReshapeInputOutputMismatchErrorMessage(o,c));let m=o.length,f=[];if(m>0){f[m-1]=1;for(let h=m-2;h>=0;--h)f[h]=f[h+1]*o[h+1]}let d=[];if(i>0){d[i-1]=1;for(let h=i-2;h>=0;--h)d[h]=d[h+1]*c[h+1]}let g=y.getArrayFromDType(e,a*i);for(let h=0;h<a;++h){let x=0;for(let b=0;b<m;++b)x+=r[h*m+b]*f[b];for(let b=0;b<i;++b)g[h*i+b]=Math.trunc(x/d[b]),x%=d[b]}return[g,[a,i],c]}function Ai(r,t,e,o,n,s=!1,a=0){let i=o.length,c=[t[0],r.length/t[0]],l=c[1],p=i>0?n[i-1]+1:0;if(p<0)throw new Error(I.getSparseSegmentReductionNegativeSegmentIdsErrorMessage());let m=t.slice();m[0]=p;let f=m.reduce((N,w)=>N*w,1),d=y.getArrayFromDType(e,f);if(i===0)return p>0&&d.fill(a),[d,m];if(p<=0)throw new Error(I.getSparseSegmentReductionNegativeSegmentIdsErrorMessage());let g=0,h=1,x=0,b=n[g];for(;;){let N=0;if(h<i){if(N=n[h],b===N){++h;continue}if(b>=N)throw new Error(I.getSparseSegmentReductionNonIncreasingSegmentIdsErrorMessage())}if(b<0||b>=p)throw new Error(I.getSparseSegmentReductionSegmentIdOutOfRangeErrorMessage(b,p));b>x&&d.fill(a,x*l,b*l);for(let w=g;w<h;++w){let E=o[w];if(E<0||E>=c[0])throw new Error(I.getSparseSegmentReductionIndicesOutOfRangeErrorMessage(w,o[w],c[0]));for(let $=0;$<l;$++)d[b*l+$]+=r[E*l+$]}if(s)for(let w=0;w<l;w++)d[b*l+w]/=h-g;if(g=h,++h,x=b+1,b=N,h>i)break}return x<p&&d.fill(a,x*l,p*l),[d,m]}var eS=ce(r=>Math.sqrt(r)),bP=it(On,r=>Math.sqrt(r)),rS={kernelName:On,backendName:"cpu",kernelFunc:bP};var ih=xt(((r,t)=>{let e=r-t;return e*e})),CP=Nt(Pn,ih),oS={kernelName:Pn,backendName:"cpu",kernelFunc:CP};var ch=ce((r,t)=>{let{pattern:e,replaceGlobal:o,rewrite:n}=t;return r.replace(new RegExp(e,o?"g":""),n)}),SP=Pe(Ln,ch),nS={kernelName:Ln,backendName:"cpu",kernelFunc:SP};function rp(r,t,e,o){let n=rt(r,t.dtype);for(let s=0;s<n.size;s++){let a=n.indexToLoc(s),i=new Array(a.length);for(let c=0;c<i.length;c++)i[c]=a[c]*e[c]+o[c];n.set(t.get(...i),...a)}return n}var lh=class{constructor(t,e,o,n,s,a){this.separator=y.encodeString(t),this.nGramWidths=e,this.leftPad=y.encodeString(o),this.rightPad=y.encodeString(n),this.padWidth=s,this.preserveShort=a}getPadWidth(t){return Math.min(this.padWidth<0?t-1:this.padWidth,t-1)}getNumNGrams(t,e){let o=this.getPadWidth(e);return Math.max(0,t+2*o-e+1)}createNGrams(t,e,o,n,s,a){for(let i=0;i<s;++i){let c=this.getPadWidth(a),l=Math.max(0,c-i),u=Math.max(0,c-(s-(i+1))),p=a-(l+u),m=e+(l>0?0:i-c),f=0;f+=l*this.leftPad.length;for(let b=0;b<p;++b)f+=t[m+b].length;f+=u*this.rightPad.length;let d=l+u+p-1;f+=d*this.separator.length,o[n+i]=new Uint8Array(f);let g=o[n+i],h=0,x=b=>b.forEach(N=>g[h++]=N);for(let b=0;b<l;++b)x(this.leftPad),x(this.separator);for(let b=0;b<p-1;++b)x(t[m+b]),x(this.separator);if(p>0){x(t[m+p-1]);for(let b=0;b<u;++b)x(this.separator),x(this.rightPad)}else{for(let b=0;b<u-1;++b)x(this.rightPad),x(this.separator);x(this.rightPad)}}}compute(t,e){let o=t.length,n=e.length;if(n>0){let c=e[0];if(c!==0)throw new Error(`First split value must be 0, got ${c}`);for(let l=1;l<n;++l){let u=e[l]>=c;if(u=u&&e[l]<=o,!u)throw new Error(`Invalid split value ${e[l]}, must be in [${c}, ${o}]`);c=e[l]}if(c!==o)throw new Error(`Last split value must be data size. Expected ${o}, got ${c}`)}let s=n-1,a=y.getArrayFromDType("int32",n);if(o===0||n===0){let c=new Array(o);for(let l=0;l<=s;++l)a[l]=0;return[c,a]}a[0]=0;for(let c=1;c<=s;++c){let l=e[c]-e[c-1],u=0;this.nGramWidths.forEach(p=>{u+=this.getNumNGrams(l,p)}),this.preserveShort&&l>0&&u===0&&(u=1),a[c]=a[c-1]+u}let i=new Array(a[s]);for(let c=0;c<s;++c){let l=e[c],u=a[c];if(this.nGramWidths.forEach(p=>{let m=e[c+1]-e[c],f=this.getNumNGrams(m,p);this.createNGrams(t,l,i,u,f,p),u+=f}),this.preserveShort&&u===a[c]){let p=e[c+1]-e[c];if(p===0)continue;let m=p+2*this.padWidth;this.createNGrams(t,l,i,u,1,m)}}return[i,a]}};function op(r,t,e,o,n,s,a,i){return new lh(e,o,n,s,a,i).compute(r,t)}function wP(r,t,e,o){if(!r.length)return;if(t.length===0){for(let s=0;s<r.length;++s)o.push(r.subarray(s,s+1));return}if(t.length===1){let s=t[0],a=r.indexOf(s);for(;a!==-1;){let i=r.subarray(0,a);(!e||i.length!==0)&&o.push(i),r=r.subarray(a+1),a=r.indexOf(s)}(!e||r.length!==0)&&o.push(r);return}let n=0;for(let s=0;s<r.length+1;s++)if(s===r.length||t.indexOf(r[s])!==-1){let a=r.subarray(n,s);(!e||a.length!==0)&&o.push(a),n=s+1}}function np(r,t,e){let o=r.length,n=[],s=0,a=0,i=new Array(o);for(let m=0;m<o;++m){let f=n.length;wP(r[m],t,e,n);let d=n.length-f;i[m]=d,s+=d,a=Math.max(a,d)}let c=y.getArrayFromDType("int32",s*2),l=new Array(s),u=[o,a],p=0;for(let m=0;m<o;++m)for(let f=0;f<i[m];++f)c[p*2]=m,c[p*2+1]=f,l[p]=n[p],++p;return[c,l,u]}function sp(r,t){let e=y.getArrayFromDType("int32",r.length);for(let o=0;o<r.length;++o)e[o]=y.fingerPrint64(r[o]).modulo(t).getLowBitsUnsigned();return e}var uh=xt(((r,t)=>r-t)),NP=Ei(((r,t,e,o)=>({real:r-e,imag:t-o}))),Fc=Nt("Sub",uh,NP),sS={kernelName:"Sub",backendName:"cpu",kernelFunc:Fc};function ap(r,t){let e=new Array(r.rank);for(let n=0;n<e.length;n++)e[n]=r.shape[n]*t[n];let o=rt(e,r.dtype);for(let n=0;n<o.values.length;++n){let s=o.indexToLoc(n),a=new Array(r.rank);for(let c=0;c<a.length;c++)a[c]=s[c]%r.shape[c];let i=r.locToIndex(a);o.values[n]=r.values[i]}return o}var Oc=(r,t)=>{let e=t.value-r.value;return e===0?r.index-t.index:e};function aS(r,t,e=0,o=r.length-1){for(;o>e;){if(o-e>600){let i=o-e+1,c=t-e+1,l=Math.log(i),u=.5*Math.exp(2*l/3),p=.5*Math.sqrt(l*u*(i-u)/i)*Math.sign(c-i/2),m=Math.max(e,Math.floor(t-c*u/i+p)),f=Math.min(o,Math.floor(t+(i-c)*u/i+p));aS(r,t,m,f)}let n=r[t],s=e,a=o;for(y.swap(r,e,t),Oc(r[o],n)>0&&y.swap(r,e,o);s<a;){for(y.swap(r,s,a),s++,a--;Oc(r[s],n)<0;)s=s+1;for(;Oc(r[a],n)>0;)a=a-1}Oc(r[e],n)===0?y.swap(r,e,a):(a=a+1,y.swap(r,a,o)),a<=t&&(e=a+1),t<=a&&(o=a-1)}}function ip(r,t,e,o,n){let s=t[t.length-1],[a,i]=[r.length/s,s],c=y.getTypedArrayFromDType(e,a*o),l=y.getTypedArrayFromDType("int32",a*o);for(let p=0;p<a;p++){let m=p*i,f=r.subarray(m,m+i),d=new Array(f.length);f.forEach((b,N)=>d[N]={value:b,index:N}),o<d.length&&(aS(d,o),d=d.slice(0,o)),n&&d.sort(Oc);let g=p*o,h=c.subarray(g,g+o),x=l.subarray(g,g+o);for(let b=0;b<o;b++)h[b]=d[b].value,x[b]=d[b].index}let u=t.slice();return u[u.length-1]=o,[rt(u,e,c),rt(u,"int32",l)]}function cp(r,t,e,o){let n=y.parseAxisParam(t,e)[0],s=[1,e[0],1];for(let d=0;d<n;d++)s[0]*=e[d];s[1]=e[n];for(let d=n+1;d<e.length;d++)s[2]*=e[d];let a=new Map,i=new Int32Array(e[n]),c=new It(s,o,r),l=[],u=s[0]===1&&s[2]===1;for(let d=0;d<e[n];d++){let g;if(u)g=r[d].toString();else{let x=[];for(let b=0;b<s[0];b++)for(let N=0;N<s[2];N++)x.push(c.get(b,d,N));g=x.join(",")}let h=a.get(g);if(h!=null)i[d]=h;else{let x=a.size;a.set(g,x),i[d]=x,l.push(d)}}let p=s.slice();p[1]=a.size;let m=new It(p,o);l.forEach((d,g)=>{for(let h=0;h<s[0];h++)for(let x=0;x<s[2];x++)m.set(c.get(h,d,x),h,g,x)});let f=e.slice();return f[n]=p[1],{outputValues:m.values,outputShape:f,indices:i}}$l("cpu",()=>new Dc,1);var mh=it("Elu",r=>r>=0?r:Math.exp(r)-1),iS={kernelName:"Elu",backendName:"cpu",kernelFunc:mh};function fh(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{alpha:s}=o;W([n],"leakyRelu");let a=y.sizeFromShape(n.shape),i=e.data.get(n.dataId).values,c=y.getTypedArrayFromDType("float32",a);for(let l=0;l<i.length;l++)c[l]=i[l]<0?s*i[l]:i[l];return e.makeTensorInfo(n.shape,"float32",c)}var cS={kernelName:fa,backendName:"cpu",kernelFunc:fh};var TP=xt((r,t)=>r<0?t*r:r);function dh(r){let{inputs:t,backend:e}=r,{x:o,alpha:n}=t;W([o,n],"prelu");let s=e.data.get(o.dataId).values,a=e.data.get(n.dataId).values,[i,c]=TP(o.shape,n.shape,s,a,"float32");return e.makeTensorInfo(c,"float32",i)}var lS={kernelName:Ea,backendName:"cpu",kernelFunc:dh};var hh=it(vn,r=>Math.max(0,r)),uS={kernelName:vn,backendName:"cpu",kernelFunc:hh};var gh=it(kn,r=>Math.min(Math.max(0,r),6)),pS={kernelName:kn,backendName:"cpu",kernelFunc:gh};function fs(r,t,e,o,n){if(e==="linear")return Ce({inputs:{x:t},backend:r});if(e==="relu")return hh({inputs:{x:t},backend:r});if(e==="elu")return mh({inputs:{x:t},backend:r});if(e==="relu6")return gh({inputs:{x:t},backend:r});if(e==="prelu")return dh({inputs:{x:t,alpha:o},backend:r});if(e==="leakyrelu")return fh({inputs:{x:t},backend:r,attrs:{alpha:n}});if(e==="sigmoid")return sh({inputs:{x:t},backend:r});throw new Error(`Activation ${e} has not been implemented for the CPU backend.`)}function yt(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{shape:s}=o,a=y.sizeFromShape(n.shape),i=y.inferFromImplicitShape(s,a),c=y.sizeFromShape(i);y.assert(a===c,()=>`The new shape (${i}) has ${c} elements and the old shape (${n.shape}) has ${a} elements. The new shape and old shape must have the same number of elements.`),e.incRef(n.dataId);let l=e.data.get(n.dataId);if(l.complexTensorInfos!=null){let u=l.complexTensorInfos.real,p=l.complexTensorInfos.imag;u.shape=i,p.shape=i}return{dataId:n.dataId,shape:i,dtype:n.dtype}}var mS={kernelName:Oa,backendName:"cpu",kernelFunc:yt};function xh(r){let{inputs:t,backend:e,attrs:o}=r,{a:n,b:s}=t,{transposeA:a,transposeB:i}=o;W([n,s],"matMul");let c=n.shape.length,l=s.shape.length,u=a?n.shape[c-2]:n.shape[c-1],p=i?s.shape[l-1]:s.shape[l-2],m=a?n.shape[c-1]:n.shape[c-2],f=i?s.shape[l-2]:s.shape[l-1],d=n.shape.slice(0,-2),g=s.shape.slice(0,-2),h=y.sizeFromShape(d),x=y.sizeFromShape(g),N=Or.assertAndGetBroadcastShape(n.shape.slice(0,-2),s.shape.slice(0,-2)).concat([m,f]);y.assert(u===p,()=>`Error in matMul: inner shapes (${u}) and (${p}) of Tensors with shapes ${n.shape} and ${s.shape} and transposeA=${a} and transposeB=${i} must match.`);let w=a?[h,u,m]:[h,m,u],E=i?[x,f,p]:[x,p,f],$=yt({inputs:{x:n},backend:e,attrs:{shape:w}}),R=yt({inputs:{x:s},backend:e,attrs:{shape:E}}),A=a?$.shape[1]:$.shape[2],_=a?$.shape[2]:$.shape[1],F=i?R.shape[1]:R.shape[2],O=Math.max(h,x),L=e.data.get($.dataId).values,B=e.data.get(R.dataId).values,M=y.computeStrides($.shape),V=y.computeStrides(R.shape),[G,U,z]=a?[M[0],1,M[1]]:[M[0],M[1],1],[H,j,X]=i?[1,V[1],V[0]]:[V[1],1,V[0]],Q=_*F,Y=rt([O,_,F],$.dtype),tt=Y.values,Z=e.blockSize;for(let ot=0;ot<O;ot++){let lt=ot%h,ft=ot%x;for(let pt=0;pt<_;pt+=Z){let bt=Math.min(pt+Z,_);for(let Ct=0;Ct<F;Ct+=Z){let Dt=Math.min(Ct+Z,F);for(let Lt=0;Lt<A;Lt+=Z){let Jt=Math.min(Lt+Z,A);for(let Bt=pt;Bt<bt;Bt++)for(let Ft=Ct;Ft<Dt;Ft++){let Zt=0;for(let Ht=Lt;Ht<Jt;Ht++){let Hr=L[lt*G+Bt*U+Ht*z],he=B[Ht*H+Ft*j+ft*X];Zt+=Hr*he}tt[ot*Q+(Bt*F+Ft)]+=Zt}}}}}return e.disposeIntermediateTensorInfo($),e.disposeIntermediateTensorInfo(R),e.makeTensorInfo(N,Y.dtype,Y.values)}var fS={kernelName:Ps,backendName:"cpu",kernelFunc:xh};function IP(r){let{inputs:t,backend:e,attrs:o}=r,{a:n,b:s,bias:a,preluActivationWeights:i}=t,{transposeA:c,transposeB:l,activation:u,leakyreluAlpha:p}=o,m,f,d,g=[];m=xh({inputs:{a:n,b:s},attrs:{transposeA:c,transposeB:l},backend:e}),a&&(f=Mr({inputs:{a:m,b:a},backend:e}),g.push(m),m=f),u&&(d=fs(e,m,u,i,p),g.push(m),m=d);for(let x of g)e.disposeIntermediateTensorInfo(x);return m}var dS={kernelName:Mn,backendName:"cpu",kernelFunc:IP};var vP=it(qo,r=>Math.acos(r)),hS={kernelName:qo,backendName:"cpu",kernelFunc:vP};var kP=it(jo,r=>Math.acosh(r)),gS={kernelName:jo,backendName:"cpu",kernelFunc:kP};function EP(r){let{inputs:t,backend:e}=r,o=t;W(t,"addN");let n=o.map(i=>e.data.get(i.dataId).values),s=rt(o[0].shape,o[0].dtype),a=s.values;for(let i=0;i<o.length;i++){let c=n[i];for(let l=0;l<a.length;l++)a[l]+=c[l]}return e.makeTensorInfo(s.shape,s.dtype,s.values)}var xS={kernelName:As,backendName:"cpu",kernelFunc:EP};function $P(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o;W(n,"all");let i=y.parseAxisParam(s,n.shape),c=i,l=I.getAxesPermutation(c,n.shape.length),u=n;l!=null&&(u=zt({inputs:{x:n},backend:e,attrs:{perm:l}}),c=I.getInnerMostAxes(c.length,n.shape.length)),I.assertAxesAreInnerMostDims("all",c,u.shape.length);let[p,m]=I.computeOutAndReduceShapes(u.shape,c),f=y.sizeFromShape(m),d=y.makeZerosTypedArray(y.sizeFromShape(p),u.dtype),g=e.data.get(u.dataId).values;for(let x=0;x<d.length;++x){let b=x*f,N=g[b];for(let w=0;w<f;++w){let E=g[b+w];N=N&&E}d[x]=N}l!=null&&e.disposeIntermediateTensorInfo(u);let h=e.makeTensorInfo(p,u.dtype,d);if(a){let x=I.expandShapeToKeepDim(p,i),b=yt({inputs:{x:h},backend:e,attrs:{shape:x}});return e.disposeIntermediateTensorInfo(h),b}return h}var yS={kernelName:"All",backendName:"cpu",kernelFunc:$P};function RP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o;W(n,"any");let i=y.parseAxisParam(s,n.shape),c=i,l=I.getAxesPermutation(c,n.shape.length),u=n;l!=null&&(u=zt({inputs:{x:n},backend:e,attrs:{perm:l}}),c=I.getInnerMostAxes(c.length,n.shape.length)),I.assertAxesAreInnerMostDims("any",c,u.shape.length);let[p,m]=I.computeOutAndReduceShapes(u.shape,c),f=y.sizeFromShape(m),d=y.makeZerosTypedArray(y.sizeFromShape(p),u.dtype),g=e.data.get(u.dataId).values;for(let x=0;x<d.length;++x){let b=x*f,N=g[b];for(let w=0;w<f;++w){let E=g[b+w];N=N||E}d[x]=N}l!=null&&e.disposeIntermediateTensorInfo(u);let h=e.makeTensorInfo(p,u.dtype,d);if(a){let x=I.expandShapeToKeepDim(p,i),b=yt({inputs:{x:h},backend:e,attrs:{shape:x}});return e.disposeIntermediateTensorInfo(h),b}return h}var bS={kernelName:"Any",backendName:"cpu",kernelFunc:RP};function AP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s}=o;W(n,"argMax");let a=y.parseAxisParam(s,n.shape),i=I.getAxesPermutation(a,n.shape.length),c=n,l=[];i!=null&&(c=zt({inputs:{x:n},backend:e,attrs:{perm:i}}),l.push(c),a=I.getInnerMostAxes(a.length,c.shape.length)),a=[a[0]],I.assertAxesAreInnerMostDims("argMax",a,c.shape.length);let[u,p]=I.computeOutAndReduceShapes(c.shape,a),m=y.sizeFromShape(u),f=y.makeZerosTypedArray(m,"int32"),d=y.sizeFromShape(p),g=e.data.get(c.dataId).values;for(let h=0;h<f.length;++h){let x=h*d,b=g[x],N=0;for(let w=0;w<d;++w){let E=g[x+w];E>b&&(b=E,N=w)}f[h]=N}return l.forEach(h=>e.disposeIntermediateTensorInfo(h)),e.makeTensorInfo(u,"int32",f)}var CS={kernelName:Ds,backendName:"cpu",kernelFunc:AP};function DP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s}=o;W(n,"argMin");let a=y.parseAxisParam(s,n.shape),i=I.getAxesPermutation(a,n.shape.length),c=n,l=[];i!=null&&(c=zt({inputs:{x:n},backend:e,attrs:{perm:i}}),l.push(c),a=I.getInnerMostAxes(a.length,c.shape.length)),a=[a[0]],I.assertAxesAreInnerMostDims("argMin",a,c.shape.length);let[u,p]=I.computeOutAndReduceShapes(c.shape,a),m=y.sizeFromShape(u),f=y.makeZerosTypedArray(m,"int32"),d=y.sizeFromShape(p),g=e.data.get(c.dataId).values;for(let h=0;h<f.length;++h){let x=h*d,b=g[x],N=0;for(let w=0;w<d;++w){let E=g[x+w];E<b&&(b=E,N=w)}f[h]=N}return l.forEach(h=>e.disposeIntermediateTensorInfo(h)),e.makeTensorInfo(u,"int32",f)}var SS={kernelName:_s,backendName:"cpu",kernelFunc:DP};var _P=it(Xo,r=>Math.asin(r)),wS={kernelName:Xo,backendName:"cpu",kernelFunc:_P};var FP=it(Yo,r=>Math.asinh(r)),NS={kernelName:Yo,backendName:"cpu",kernelFunc:FP};var OP=it(Zo,r=>Math.atan(r)),TS={kernelName:Zo,backendName:"cpu",kernelFunc:OP};var PP=xt((r,t)=>Math.atan2(r,t)),LP=Nt(Jo,PP),IS={kernelName:Jo,backendName:"cpu",kernelFunc:LP};var BP=it(Qo,r=>Math.atanh(r)),vS={kernelName:Qo,backendName:"cpu",kernelFunc:BP};function Di(r,t,e,o,n,s){let a=n.strideHeight,i=n.strideWidth,c=n.dilationHeight,l=n.dilationWidth,u=n.effectiveFilterHeight,p=n.effectiveFilterWidth,m=n.padInfo.top,f=n.padInfo.left,d=s==="max"?Number.NEGATIVE_INFINITY:Number.POSITIVE_INFINITY,g=rt(n.outShape,e),h=g.values,x=n.outShape[1]*n.outShape[2]*n.outShape[3],b=n.outShape[2]*n.outShape[3],N=n.outShape[3];for(let w=0;w<n.batchSize;++w){let E=w*x,$=w*o[0];for(let R=0;R<n.inChannels;++R)for(let A=0;A<n.outHeight;++A){let _=A*a-m,F=Math.max(0,_),O=Math.min(n.inHeight,u+_),L=E+A*b;for(let B=0;B<n.outWidth;++B){let M=B*i-f,V=Math.max(0,M),G=Math.min(n.inWidth,p+M),U=d,z=0,H=0;for(let X=F;X<O;X+=c){let Q=$+X*o[1];for(let Y=V;Y<G;Y+=l){let tt=Q+Y*o[2],Z=r[tt+R];s==="max"&&Z>U?U=Z:s==="avg"&&(z+=Z,H++)}if(isNaN(U))break}let j=L+B*N+R;h[j]=s==="avg"?z/H:U}}}return g}function lp(r,t,e,o,n=!1,s=!1){let a=rt(o.outShape,"int32"),i=o.strideHeight,c=o.strideWidth,l=o.dilationHeight,u=o.dilationWidth,p=o.effectiveFilterHeight,m=o.effectiveFilterWidth,f=o.padInfo.top,d=o.padInfo.left,g=rt(t,e,r);for(let h=0;h<o.batchSize;++h)for(let x=0;x<o.inChannels;++x)for(let b=0;b<o.outHeight;++b){let N=b*i-f,w=N;for(;w<0;)w+=l;let E=Math.min(o.inHeight,p+N);for(let $=0;$<o.outWidth;++$){let R=$*c-d,A=R;for(;A<0;)A+=u;let _=Math.min(o.inWidth,m+R),F=Number.NEGATIVE_INFINITY,O=-1;for(let L=w;L<E;L+=l){let B=L-N;for(let M=A;M<_;M+=u){let V=M-R,G=g.get(h,L,M,x);G>F&&(F=G,n?O=s?((h*o.inHeight+L)*o.inWidth+M)*o.inChannels+x:(L*o.inWidth+M)*o.inChannels+x:O=B*m+V)}}a.set(O,h,b,$,x)}}return a}function up(r,t,e,o,n,s){let a=n.strideDepth,i=n.strideHeight,c=n.strideWidth,l=n.dilationDepth,u=n.dilationHeight,p=n.dilationWidth,m=n.effectiveFilterDepth,f=n.effectiveFilterHeight,d=n.effectiveFilterWidth,g=n.padInfo.front,h=n.padInfo.top,x=n.padInfo.left,b=s==="max"?Number.NEGATIVE_INFINITY:Number.POSITIVE_INFINITY,N=rt(n.outShape,e),w=N.values,E=n.outShape[1]*n.outShape[2]*n.outShape[3]*n.outShape[4],$=n.outShape[2]*n.outShape[3]*n.outShape[4],R=n.outShape[3]*n.outShape[4],A=n.outShape[4];for(let _=0;_<n.batchSize;++_){let F=_*E,O=_*o[0];for(let L=0;L<n.inChannels;++L)for(let B=0;B<n.outDepth;++B){let M=B*a-g,V=M;for(;V<0;)V+=l;let G=Math.min(n.inDepth,m+M),U=F+B*$;for(let z=0;z<n.outHeight;++z){let H=z*i-h,j=H;for(;j<0;)j+=u;let X=Math.min(n.inHeight,f+H),Q=U+z*R;for(let Y=0;Y<n.outWidth;++Y){let tt=Y*c-x,Z=tt;for(;Z<0;)Z+=p;let ot=Math.min(n.inWidth,d+tt),lt=Q+Y*A,ft=b,pt=0,bt=0;for(let Dt=V;Dt<G;Dt+=l){let Lt=O+Dt*o[1];for(let Jt=j;Jt<X;Jt+=u){let Bt=Lt+Jt*o[2];for(let Ft=Z;Ft<ot;Ft+=p){let Zt=Bt+Ft*o[3],Ht=r[Zt+L];if(s==="max"&&Ht>ft?ft=Ht:s==="avg"&&(pt+=Ht,bt++),isNaN(ft))break}if(isNaN(ft))break}if(isNaN(ft))break}let Ct=lt+L;w[Ct]=s==="avg"?pt/Math.max(bt,1):ft}}}}return N}function kS(r,t){let e=rt(t.outShape,"int32"),o=t.strideDepth,n=t.strideHeight,s=t.strideWidth,a=t.dilationDepth,i=t.dilationHeight,c=t.dilationWidth,l=t.effectiveFilterDepth,u=t.effectiveFilterHeight,p=t.effectiveFilterWidth,m=t.padInfo.front,f=t.padInfo.top,d=t.padInfo.left;for(let g=0;g<t.batchSize;++g)for(let h=0;h<t.inChannels;++h)for(let x=0;x<t.outDepth;++x){let b=x*o-m,N=b;for(;N<0;)N+=a;let w=Math.min(t.inDepth,l+b);for(let E=0;E<t.outHeight;++E){let $=E*n-f,R=$;for(;R<0;)R+=i;let A=Math.min(t.inHeight,u+$);for(let _=0;_<t.outWidth;++_){let F=_*s-d,O=F;for(;O<0;)O+=c;let L=Math.min(t.inWidth,p+F),B=Number.NEGATIVE_INFINITY,M=-1;for(let V=N;V<w;V+=a){let G=V-b;for(let U=R;U<A;U+=i){let z=U-$;for(let H=O;H<L;H+=c){let j=H-F,X=r.get(g,V,U,H,h);X>=B&&(B=X,M=G*u*p+z*u+j)}}}e.set(M,g,x,E,_,h)}}}return e}function VP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t;W(n,"avgPool");let{filterSize:s,strides:a,pad:i,dimRoundingMode:c}=o,l=1;y.assert(I.eitherStridesOrDilationsAreOne(a,l),()=>`Error in avgPool: Either strides or dilations must be 1. Got strides ${a} and dilations '${l}'`);let u=I.computePool2DInfo(n.shape,s,a,l,i,c),p;if(u.filterWidth===1&&u.filterHeight===1&&y.arraysEqual(u.inShape,u.outShape))p=Ce({inputs:{x:n},backend:e});else{let m=e.data.get(n.dataId).values,f=y.computeStrides(n.shape),d=Di(m,n.shape,n.dtype,f,u,"avg");p=e.makeTensorInfo(u.outShape,n.dtype,d.values)}return p}var ES={kernelName:Fs,backendName:"cpu",kernelFunc:VP};function MP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{filterSize:s,strides:a,pad:i,dimRoundingMode:c,dataFormat:l}=o;W(n,"avgPool3d");let u=I.computePool3DInfo(n.shape,s,a,1,i,c,l),p=e.data.get(n.dataId).values,m=up(p,n.shape,n.dtype,y.computeStrides(n.shape),u,"avg");return e.makeTensorInfo(m.shape,"float32",m.values)}var $S={kernelName:Os,backendName:"cpu",kernelFunc:MP};function zP(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,input:s}=t,{filterSize:a,strides:i,pad:c,dimRoundingMode:l}=o;W([n,s],"avgPool3DGrad");let u=I.computePool3DInfo(s.shape,a,i,1,c,l),p=u.strideDepth,m=u.strideHeight,f=u.strideWidth,d=u.filterDepth,g=u.filterHeight,h=u.filterWidth,x=u.dilationDepth,b=u.dilationHeight,N=u.dilationWidth,w=u.effectiveFilterDepth,E=u.effectiveFilterHeight,$=u.effectiveFilterWidth,R=w-1-u.padInfo.front,A=$-1-u.padInfo.left,_=E-1-u.padInfo.top,F=rt(s.shape,"float32"),O=1/(d*g*h),L=e.bufferSync(n);for(let B=0;B<u.batchSize;++B)for(let M=0;M<u.inChannels;++M)for(let V=0;V<u.inDepth;++V)for(let G=0;G<u.inHeight;++G)for(let U=0;U<u.inWidth;++U){let z=V-R,H=G-_,j=U-A,X=0;for(let Q=0;Q<w;Q+=x){let Y=(z+Q)/p;if(!(Y<0||Y>=u.outDepth||Math.floor(Y)!==Y))for(let tt=0;tt<E;tt+=b){let Z=(H+tt)/m;if(!(Z<0||Z>=u.outHeight||Math.floor(Z)!==Z))for(let ot=0;ot<$;ot+=N){let lt=(j+ot)/f;if(lt<0||lt>=u.outWidth||Math.floor(lt)!==lt)continue;let ft=L.get(B,Y,Z,lt,M);X+=ft}}}F.set(X*O,B,V,G,U,M)}return e.makeTensorInfo(F.shape,F.dtype,F.values)}var RS={kernelName:ll,backendName:"cpu",kernelFunc:zP};function WP(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,input:s}=t,a=s;W([n,s],"avgPoolGrad");let{filterSize:i,strides:c,pad:l}=o,u=I.computePool2DInfo(a.shape,i,c,1,l),p=u.strideHeight,m=u.strideWidth,f=u.filterHeight,d=u.filterWidth,g=u.dilationHeight,h=u.dilationWidth,x=u.effectiveFilterHeight,b=u.effectiveFilterWidth,N=b-1-u.padInfo.left,w=x-1-u.padInfo.top,E=rt(a.shape,"float32"),$=1/(f*d),R=e.data.get(n.dataId).values,A=rt(n.shape,"float32",R);for(let _=0;_<u.batchSize;++_)for(let F=0;F<u.inChannels;++F)for(let O=0;O<u.inHeight;++O)for(let L=0;L<u.inWidth;++L){let B=O-w,M=L-N,V=0;for(let G=0;G<x;G+=g){let U=(B+G)/p;if(!(U<0||U>=u.outHeight||Math.floor(U)!==U))for(let z=0;z<b;z+=h){let H=(M+z)/m;if(H<0||H>=u.outWidth||Math.floor(H)!==H)continue;let j=A.get(_,U,H,F);V+=j}}E.set(V*$,_,O,L,F)}return e.makeTensorInfo(E.shape,E.dtype,E.values)}var AS={kernelName:cl,backendName:"cpu",kernelFunc:WP};function GP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,scale:s,offset:a,mean:i,variance:c}=t;y.assert(i.shape.length===c.shape.length,()=>"Batch normalization gradient requires mean and variance to have equal ranks."),y.assert(a==null||i.shape.length===a.shape.length,()=>"Batch normalization gradient requires mean and offset to have equal ranks."),y.assert(s==null||i.shape.length===s.shape.length,()=>"Batch normalization gradient requires mean and scale to have equal ranks."),W([n,i,c,s,a],"batchNorm");let{varianceEpsilon:l}=o;l==null&&(l=.001);let u=e.data.get(n.dataId).values,p=e.data.get(i.dataId).values,m=e.data.get(c.dataId).values,f=s?e.data.get(s.dataId).values:new Float32Array([1]),d=a?e.data.get(a.dataId).values:new Float32Array([0]),g=new Float32Array(u.length),h=d.length,x=f.length,b=m.length,N=p.length,w=0,E=0,$=0,R=0;for(let A=0;A<u.length;++A)g[A]=d[w++]+(u[A]-p[E++])*f[$++]/Math.sqrt(m[R++]+l),w>=h&&(w=0),E>=N&&(E=0),$>=x&&($=0),R>=b&&(R=0);return e.makeTensorInfo(n.shape,n.dtype,g)}var DS={kernelName:ca,backendName:"cpu",kernelFunc:GP};function UP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{blockShape:s,crops:a}=o;W([n],"batchToSpaceND");let i=s.reduce((x,b)=>x*b),c=I.getReshaped(n.shape,s,i),l=I.getPermuted(c.length,s.length),u=I.getReshapedPermuted(n.shape,s,i),p=I.getSliceBeginCoords(a,s.length),m=I.getSliceSize(u,a,s.length),f=yt({inputs:{x:n},backend:e,attrs:{shape:c}}),d=zt({inputs:{x:f},backend:e,attrs:{perm:l}}),g=yt({inputs:{x:d},backend:e,attrs:{shape:u}}),h=dr({inputs:{x:g},backend:e,attrs:{begin:p,size:m}});return e.disposeIntermediateTensorInfo(f),e.disposeIntermediateTensorInfo(d),e.disposeIntermediateTensorInfo(g),h}var _S={kernelName:Ls,backendName:"cpu",kernelFunc:UP};function HP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,weights:s}=t,{size:a}=o,i=e.data.get(n.dataId).values,c=e.data.get(s.dataId).values,l=$i(i,c,s.dtype,s.shape,a);return e.makeTensorInfo([a],s.dtype,l)}var FS={kernelName:Bs,backendName:"cpu",kernelFunc:HP};function KP(r){let{inputs:t,backend:e}=r,{s0:o,s1:n}=t,s=e.data.get(o.dataId).values,a=e.data.get(n.dataId).values,i=I.assertAndGetBroadcastShape(Array.from(s),Array.from(a));return e.makeTensorInfo([i.length],"int32",Int32Array.from(i))}var OS={kernelName:Vs,backendName:"cpu",kernelFunc:KP};var qP=it(rn,(r,t)=>{let e=t;return r>e.clipValueMax?e.clipValueMax:r<e.clipValueMin?e.clipValueMin:r}),PS={kernelName:rn,backendName:"cpu",kernelFunc:qP};var jP=r=>{let{x:t}=r.inputs,e=r.backend,o=new Float32Array(y.sizeFromShape(t.shape)),n=e.data.get(t.dataId),s=n.complexTensorInfos.real,a=n.complexTensorInfos.imag,i=e.data.get(s.dataId).values,c=e.data.get(a.dataId).values;for(let l=0;l<i.length;l++){let u=i[l],p=c[l];o[l]=Math.hypot(u,p)}return e.makeOutput(o,t.shape,"float32")},LS={kernelName:zs,backendName:"cpu",kernelFunc:jP};function zr(r){let{inputs:t,backend:e}=r,{input:o}=t,n=e.data.get(o.dataId).complexTensorInfos.imag,s=e.data.get(n.dataId).values;return e.makeTensorInfo(n.shape,n.dtype,s)}var BS={kernelName:ma,backendName:"cpu",kernelFunc:zr};function Fo(r){let{inputs:t,backend:e,attrs:o}=r,{axis:n}=o,s=y.parseAxisParam(n,t[0].shape)[0],a=t.map(g=>g.shape);I.assertParamsConsistent(a,s);let i=I.computeOutShape(t.map(g=>g.shape),s);if(y.sizeFromShape(i)===0)return e.makeTensorInfo(i,t[0].dtype,[]);let c=t.filter(g=>y.sizeFromShape(g.shape)>0);if(c.length===1)return Ce({inputs:{x:c[0]},backend:e});if(c[0].dtype==="complex64"){let g=c.map(w=>pr({inputs:{input:w},backend:e})),h=c.map(w=>zr({inputs:{input:w},backend:e})),x=Fo({inputs:g,backend:e,attrs:{axis:s}}),b=Fo({inputs:h,backend:e,attrs:{axis:s}}),N=se({inputs:{real:x,imag:b},backend:e});return g.forEach(w=>e.disposeIntermediateTensorInfo(w)),h.forEach(w=>e.disposeIntermediateTensorInfo(w)),e.disposeIntermediateTensorInfo(x),e.disposeIntermediateTensorInfo(b),N}let l=c.map(g=>{let x=[-1,y.sizeFromShape(g.shape.slice(s))];return yt({inputs:{x:g},backend:e,attrs:{shape:x}})}),u=l.map(g=>({vals:e.data.get(g.dataId).values,shape:g.shape}));i=I.computeOutShape(l.map(g=>g.shape),1);let p=l[0].shape[0]===1,m=Hu(u,i,t[0].dtype,p),f=I.computeOutShape(c.map(g=>g.shape),s),d=e.makeTensorInfo(f,t[0].dtype,m);return l.forEach(g=>e.disposeIntermediateTensorInfo(g)),d}var VS={kernelName:Ws,backendName:"cpu",kernelFunc:Fo};function yh(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s}=t,{strides:a,pad:i,dataFormat:c,dilations:l,dimRoundingMode:u}=o;W([n,s],"conv2d");let p=I.convertConv2DDataFormat(c),m=I.computeConv2DInfo(n.shape,s.shape,a,l,i,u,!1,p),f=m.filterHeight,d=m.filterWidth,g=m.dilationHeight,h=m.dilationWidth,x=m.padInfo.left,b=m.padInfo.top,N=m.dataFormat==="channelsLast",w=new It(m.outShape,n.dtype),E=y.computeStrides(n.shape),$=y.computeStrides(s.shape),R=E[0],A=N?E[1]:E[2],_=N?E[2]:1,F=N?1:E[1],O=w.strides[0],L=N?w.strides[1]:w.strides[2],B=N?w.strides[2]:1,M=N?1:w.strides[1],V=e.data.get(n.dataId).values,G=e.data.get(s.dataId).values,U=w.values;for(let z=0;z<m.batchSize;++z){let H=z*R,j=z*O;for(let X=0;X<m.outHeight;++X){let Q=j+X*L,Y=X*m.strideHeight-b;for(let tt=0;tt<f;++tt){let Z=Y+tt*g;if(Z<0||Z>=m.inHeight)continue;let ot=tt*$[0],lt=H+Z*A;for(let ft=0;ft<m.outWidth;++ft){let pt=Q+ft*B,bt=ft*m.strideWidth-x;for(let Ct=0;Ct<d;++Ct){let Dt=bt+Ct*h;if(Dt<0||Dt>=m.inWidth)continue;let Lt=ot+Ct*$[1],Jt=lt+Dt*_,Bt=Lt;for(let Ft=0;Ft<m.inChannels;++Ft){let Zt=V[Jt+Ft*F];for(let Ht=0;Ht<m.outChannels;++Ht)U[pt+Ht*M]+=Zt*G[Bt+Ht];Bt+=m.outChannels}}}}}}return e.makeTensorInfo(w.shape,w.dtype,U)}var MS={kernelName:Gs,backendName:"cpu",kernelFunc:yh};function XP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,dy:s}=t,{strides:a,pad:i,dataFormat:c,dimRoundingMode:l,filterShape:u}=o;W([n,s],"conv2dBackpropFilter");let p=I.convertConv2DDataFormat(c),m=I.computeConv2DInfo(n.shape,u,a,1,i,l,!1,p),{strideHeight:f,strideWidth:d,filterHeight:g,filterWidth:h}=m,x=m.dataFormat==="channelsLast",b=new It(m.filterShape,"float32"),N=m.padInfo.left,w=m.padInfo.top,E=e.data.get(n.dataId).values,$=e.data.get(s.dataId).values,R=new It(n.shape,n.dtype,E),A=new It(s.shape,s.dtype,$);for(let _=0;_<g;++_){let F=Math.max(0,Math.ceil((w-_)/f)),O=Math.min(m.outHeight,(m.inHeight+w-_)/f);for(let L=0;L<h;++L){let B=Math.max(0,Math.ceil((N-L)/d)),M=Math.min(m.outWidth,(m.inWidth+N-L)/d);for(let V=0;V<m.inChannels;++V)for(let G=0;G<m.outChannels;++G){let U=0;for(let z=0;z<m.batchSize;++z)for(let H=F;H<O;++H){let j=_+H*f-w;for(let X=B;X<M;++X){let Q=L+X*d-N;x?U+=R.get(z,j,Q,V)*A.get(z,H,X,G):U+=R.get(z,V,j,Q)*A.get(z,G,H,X)}}b.set(U,_,L,V,G)}}}return e.makeTensorInfo(b.shape,b.dtype,b.values)}var zS={kernelName:Us,backendName:"cpu",kernelFunc:XP};function YP(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,filter:s}=t,{inputShape:a,strides:i,pad:c,dataFormat:l,dimRoundingMode:u}=o;W([n,s],"conv2dBackpropInput");let p=y.computeStrides(s.shape),m=y.computeStrides(n.shape),f=I.convertConv2DDataFormat(l),d=I.computeConv2DInfo(a,s.shape,i,1,c,u,!1,f),g=new It(d.inShape,"float32"),h=g.values,x=e.data.get(n.dataId).values,b=e.data.get(s.dataId).values,[N,w,E]=p,{batchSize:$,filterHeight:R,filterWidth:A,inChannels:_,inHeight:F,inWidth:O,outChannels:L,outHeight:B,outWidth:M,strideHeight:V,strideWidth:G}=d;f=d.dataFormat;let U=R-1-d.padInfo.top,z=A-1-d.padInfo.left,H=f==="channelsLast",j=g.strides[0],X=H?g.strides[1]:g.strides[2],Q=H?g.strides[2]:1,Y=H?1:g.strides[1],tt=m[0],Z=H?m[1]:m[2],ot=H?m[2]:1,lt=H?1:m[1];for(let ft=0;ft<$;++ft)for(let pt=0;pt<_;++pt)for(let bt=0;bt<F;++bt){let Ct=bt-U,Dt=Math.max(0,Math.ceil(Ct/V)),Lt=Math.min(B,(R+Ct)/V);for(let Jt=0;Jt<O;++Jt){let Bt=Jt-z,Ft=Math.max(0,Math.ceil(Bt/G)),Zt=Math.min(M,(A+Bt)/G),Ht=0;for(let he=Dt;he<Lt;++he){let lo=he*V-Ct;for(let Ze=Ft;Ze<Zt;++Ze){let Wo=Ze*G-Bt,gr=tt*ft+Z*he+ot*Ze,Kr=N*(R-1-lo)+w*(A-1-Wo)+E*pt;for(let uo=0;uo<L;++uo){let po=x[gr+lt*uo],mo=b[Kr+uo];Ht+=po*mo}}}let Hr=j*ft+X*bt+Q*Jt+Y*pt;h[Hr]=Ht}}return e.makeTensorInfo(g.shape,g.dtype,g.values)}var WS={kernelName:Hs,backendName:"cpu",kernelFunc:YP};function ZP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s}=t,{strides:a,pad:i,dilations:c}=o;W([n,s],"conv3d");let l=I.computeConv3DInfo(n.shape,s.shape,a,c,i),{filterDepth:u,filterHeight:p,filterWidth:m,dilationDepth:f,dilationHeight:d,dilationWidth:g,padInfo:h}=l,x=h.front,b=h.left,N=h.top,w=new It(l.outShape,n.dtype),E=e.data.get(n.dataId).values,$=e.data.get(s.dataId).values,R=w.values,A=y.computeStrides(n.shape),_=y.computeStrides(s.shape);for(let F=0;F<l.batchSize;++F){let O=F*A[0],L=F*w.strides[0];for(let B=0;B<l.outDepth;++B){let M=L+B*w.strides[1],V=B*l.strideDepth-x;for(let G=0;G<u;++G){let U=V+G*f;if(U<0||U>=l.inDepth)continue;let z=G*_[0],H=O+U*A[1];for(let j=0;j<l.outHeight;++j){let X=M+j*w.strides[2],Q=j*l.strideHeight-N;for(let Y=0;Y<p;++Y){let tt=Q+Y*d;if(tt<0||tt>=l.inHeight)continue;let Z=z+Y*_[1],ot=H+tt*A[2];for(let lt=0;lt<l.outWidth;++lt){let ft=X+lt*l.outChannels,pt=lt*l.strideWidth-b;for(let bt=0;bt<m;++bt){let Ct=pt+bt*g;if(Ct<0||Ct>=l.inWidth)continue;let Dt=Z+bt*_[2],Lt=ot+Ct*l.inChannels,Jt=Dt;for(let Bt=0;Bt<l.inChannels;++Bt){let Ft=E[Lt+Bt];for(let Zt=0;Zt<l.outChannels;++Zt)R[ft+Zt]+=Ft*$[Jt+Zt];Jt+=l.outChannels}}}}}}}}return e.makeTensorInfo(w.shape,w.dtype,w.values)}var GS={kernelName:Ks,backendName:"cpu",kernelFunc:ZP};function QP(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,dy:s}=t,{strides:a,pad:i,filterShape:c}=o;W([n,s],"conv3dBackpropFilterV2");let l=y.computeStrides(n.shape),u=y.computeStrides(s.shape),p=I.computeConv3DInfo(n.shape,c,a,1,i),m=p.strideDepth,f=p.strideHeight,d=p.strideWidth,g=p.filterDepth,h=p.filterHeight,x=p.filterWidth,b=new It(p.filterShape,"float32"),N=b.values,[w,E,$,R]=b.strides,A=e.data.get(s.dataId).values,[_,F,O,L]=u,B=e.data.get(n.dataId).values,[M,V,G,U]=l,z=p.padInfo.front,H=p.padInfo.left,j=p.padInfo.top;for(let X=0;X<g;++X){let Q=Math.max(0,Math.ceil((z-X)/m)),Y=Math.min(p.outDepth,(p.inDepth+z-X)/m),tt=X*w;for(let Z=0;Z<h;++Z){let ot=Math.max(0,Math.ceil((j-Z)/f)),lt=Math.min(p.outHeight,(p.inHeight+j-Z)/f),ft=Z*E+tt;for(let pt=0;pt<x;++pt){let bt=Math.max(0,Math.ceil((H-pt)/d)),Ct=Math.min(p.outWidth,(p.inWidth+H-pt)/d),Dt=pt*$+ft;for(let Lt=0;Lt<p.inChannels;++Lt){let Jt=Lt*R+Dt;for(let Bt=0;Bt<p.outChannels;++Bt){let Ft=0;for(let Zt=0;Zt<p.batchSize;++Zt){let Ht=Zt*M,Hr=Zt*_;for(let he=Q;he<Y;++he){let Ze=(X+he*m-z)*V+Ht,Wo=he*F+Hr;for(let gr=ot;gr<lt;++gr){let uo=(Z+gr*f-j)*G+Ze,po=gr*O+Wo;for(let mo=bt;mo<Ct;++mo){let yf=(pt+mo*d-H)*U+uo,bf=mo*L+po;Ft+=B[yf+Lt]*A[bf+Bt]}}}}N[Jt+Bt]=Ft}}}}}return e.makeTensorInfo(b.shape,b.dtype,b.values)}var US={kernelName:ul,backendName:"cpu",kernelFunc:QP};function JP(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,filter:s}=t,{pad:a,strides:i,inputShape:c}=o;W([n],"conv3dBackpropInputV2");let l=y.computeStrides(n.shape),u=y.computeStrides(s.shape),p=I.computeConv3DInfo(c,s.shape,i,1,a),m=new It(p.inShape,"float32"),f=m.values,[d,g,h,x]=m.strides,b=e.data.get(n.dataId).values,[N,w,E,$]=l,R=e.data.get(s.dataId).values,[A,_,F,O]=u,{batchSize:L,filterDepth:B,filterHeight:M,filterWidth:V,inChannels:G,inDepth:U,inHeight:z,inWidth:H,outChannels:j,outDepth:X,outHeight:Q,outWidth:Y,strideDepth:tt,strideHeight:Z,strideWidth:ot}=p,lt=B-1-p.padInfo.front,ft=M-1-p.padInfo.top,pt=V-1-p.padInfo.left;for(let bt=0;bt<L;++bt)for(let Ct=0;Ct<G;++Ct)for(let Dt=0;Dt<U;++Dt){let Lt=Dt-lt,Jt=Math.max(0,Math.ceil(Lt/tt)),Bt=Math.min(X,(B+Lt)/tt);for(let Ft=0;Ft<z;++Ft){let Zt=Ft-ft,Ht=Math.max(0,Math.ceil(Zt/Z)),Hr=Math.min(Q,(M+Zt)/Z);for(let he=0;he<H;++he){let lo=he-pt,Ze=Math.max(0,Math.ceil(lo/ot)),Wo=Math.min(Y,(V+lo)/ot),gr=0;for(let Kr=Jt;Kr<Bt;++Kr){let uo=Kr*tt-Lt;for(let po=Ht;po<Hr;++po){let mo=po*Z-Zt;for(let tc=Ze;tc<Wo;++tc){let yf=tc*ot-lo,bf=N*bt+w*Kr+E*po+$*tc,JE=A*(B-1-uo)+_*(M-1-mo)+F*(V-1-yf)+O*Ct;for(let sl=0;sl<j;++sl){let t$=b[bf+sl],e$=R[JE+sl];gr+=t$*e$}}}}f[d*bt+g*Dt+h*Ft+x*he+Ct]=gr}}}return e.makeTensorInfo(m.shape,m.dtype,m.values)}var HS={kernelName:qs,backendName:"cpu",kernelFunc:JP};var tL=it("Cos",r=>Math.cos(r)),KS={kernelName:"Cos",backendName:"cpu",kernelFunc:tL};var eL=it(on,r=>Math.cosh(r)),qS={kernelName:on,backendName:"cpu",kernelFunc:eL};function rL(r){let{inputs:t,backend:e,attrs:o}=r,{image:n,boxes:s,boxInd:a}=t,{cropSize:i,method:c,extrapolationValue:l}=o,[u,p,m,f]=n.shape,d=s.shape[0],[g,h]=i,x=rt([d,g,h,f],"float32"),b=e.data.get(s.dataId).values,N=e.data.get(a.dataId).values,w=e.data.get(n.dataId).values,E=y.computeStrides(n.shape),$=y.computeStrides(x.shape);for(let R=0;R<d;R++){let A=R*4,_=b[A],F=b[A+1],O=b[A+2],L=b[A+3],B=N[R];if(B>=u)continue;let M=g>1?(O-_)*(p-1)/(g-1):0,V=h>1?(L-F)*(m-1)/(h-1):0;for(let G=0;G<g;G++){let U=g>1?_*(p-1)+G*M:.5*(_+O)*(p-1);if(U<0||U>p-1){for(let z=0;z<h;z++)for(let H=0;H<f;H++){let j=H+z*$[2]+G*$[1]+R*$[0];x.values[j]=l}continue}if(c==="bilinear"){let z=Math.floor(U),H=Math.ceil(U),j=U-z;for(let X=0;X<h;X++){let Q=h>1?F*(m-1)+X*V:.5*(F+L)*(m-1);if(Q<0||Q>m-1){for(let ot=0;ot<f;ot++){let lt=ot+X*$[2]+G*$[1]+R*$[0];x.values[lt]=l}continue}let Y=Math.floor(Q),tt=Math.ceil(Q),Z=Q-Y;for(let ot=0;ot<f;ot++){let lt=ot+Y*E[2]+z*E[1]+B*E[0],ft=w[lt];lt=ot+tt*E[2]+z*E[1]+B*E[0];let pt=w[lt];lt=ot+Y*E[2]+H*E[1]+B*E[0];let bt=w[lt];lt=ot+tt*E[2]+H*E[1]+B*E[0];let Ct=w[lt],Dt=ft+(pt-ft)*Z,Lt=bt+(Ct-bt)*Z;lt=ot+X*$[2]+G*$[1]+R*$[0],x.values[lt]=Dt+(Lt-Dt)*j}}}else for(let z=0;z<h;++z){let H=h>1?F*(m-1)+z*V:.5*(F+L)*(m-1);if(H<0||H>m-1){for(let Q=0;Q<f;Q++){let Y=Q+z*$[2]+G*$[1]+R*$[0];x.values[Y]=l}continue}let j=Math.round(H),X=Math.round(U);for(let Q=0;Q<f;Q++){let Y=Q+j*E[2]+X*E[1]+B*E[0],tt=Q+z*$[2]+G*$[1]+R*$[0];x.values[tt]=w[Y]}}}}return e.makeTensorInfo(x.shape,x.dtype,x.values)}var jS={kernelName:Ys,backendName:"cpu",kernelFunc:rL};function oL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,exclusive:a,reverse:i}=o;W(n,"cumprod");let c=I.getAxesPermutation([s],n.shape.length),l=n;c!=null&&(l=zt({inputs:{x:n},backend:e,attrs:{perm:c}}));let u=I.getInnerMostAxes(1,n.shape.length)[0];if(u!==l.shape.length-1)throw new Error(`backend.cumprod in CPU expects an inner-most axis=${l.shape.length-1} but got axis=${u}`);let p=te(l.dtype,"int32"),m=y.makeOnesTypedArray(y.sizeFromShape(l.shape),p),f=e.data.get(l.dataId).values,d=l.shape[l.shape.length-1],g=i?(x,b)=>x+d-b-1:(x,b)=>x+b;for(let x=0;x<f.length;x+=d)for(let b=0;b<d;b++){let N=g(x,b);if(b===0)m[N]=a?1:f[N];else{let w=g(x,b-1);m[N]=a?f[w]*m[w]:f[N]*m[w]}}let h=e.makeTensorInfo(l.shape,p,m);if(c!=null){let x=I.getUndoAxesPermutation(c),b=zt({inputs:{x:h},backend:e,attrs:{perm:x}});return e.disposeIntermediateTensorInfo(h),e.disposeIntermediateTensorInfo(l),b}return h}var XS={kernelName:js,backendName:"cpu",kernelFunc:oL};function nL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,exclusive:a,reverse:i}=o;W(n,"cumsum");let c=I.getAxesPermutation([s],n.shape.length),l=n;c!=null&&(l=zt({inputs:{x:n},backend:e,attrs:{perm:c}}));let u=I.getInnerMostAxes(1,n.shape.length)[0];if(u!==l.shape.length-1)throw new Error(`backend.cumsum in CPU expects an inner-most axis=${l.shape.length-1} but got axis=${u}`);let p=te(l.dtype,"int32"),m=y.makeZerosTypedArray(y.sizeFromShape(l.shape),p),f=e.data.get(l.dataId).values,d=l.shape[l.shape.length-1],g=i?(x,b)=>x+d-b-1:(x,b)=>x+b;for(let x=0;x<f.length;x+=d)for(let b=0;b<d;b++){let N=g(x,b);if(b===0)m[N]=a?0:f[N];else{let w=g(x,b-1);m[N]=a?f[w]+m[w]:f[N]+m[w]}}let h=e.makeTensorInfo(l.shape,p,m);if(c!=null){let x=I.getUndoAxesPermutation(c),b=zt({inputs:{x:h},backend:e,attrs:{perm:x}});return e.disposeIntermediateTensorInfo(h),e.disposeIntermediateTensorInfo(l),b}return h}var YS={kernelName:Xs,backendName:"cpu",kernelFunc:nL};function sL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,weights:s}=t,{size:a,binaryOutput:i}=o;if(n.shape.length===1){let c=e.data.get(n.dataId).values,l=e.data.get(s.dataId).values,u=$i(c,l,s.dtype,s.shape,a);return e.makeTensorInfo([a],s.dtype,u)}else if(n.shape.length===2){let c=e.bufferSync(n),l=e.bufferSync(s),u=Uu(c,l,a,i);return e.makeTensorInfo(u.shape,s.dtype,u.values)}throw new Error(`Error in denseBincount: input must be at most rank 2, but got rank${n.shape.length}.`)}var ZS={kernelName:Zs,backendName:"cpu",kernelFunc:sL};function aL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{blockSize:s,dataFormat:a}=o;y.assert(a==="NHWC",()=>`Only NHWC dataFormat supported on CPU for depthToSpace. Got ${a}`);let i=n.shape[0],c=n.shape[1],l=n.shape[2],u=n.shape[3],p=c*s,m=l*s,f=u/(s*s),d=e.data.get(n.dataId).values,g=new Float32Array(i*p*m*f),h=0;for(let x=0;x<i;++x)for(let b=0;b<p;++b){let N=Math.floor(b/s),w=b%s;for(let E=0;E<m;++E){let $=Math.floor(E/s),R=E%s,A=(w*s+R)*f;for(let _=0;_<f;++_){let O=_+A+u*($+l*(N+c*x));g[h++]=d[O]}}}return e.makeTensorInfo([i,p,m,f],n.dtype,g)}var QS={kernelName:Qs,backendName:"cpu",kernelFunc:aL};function bh(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s}=t,{strides:a,pad:i,dilations:c,dimRoundingMode:l}=o;W([n,s],"depthwiseConv2DNative");let u=y.computeStrides(n.shape),p=y.computeStrides(s.shape),m=c;m==null&&(m=[1,1]),y.assert(I.eitherStridesOrDilationsAreOne(a,m),()=>`Error in depthwiseConv2d: Either strides or dilations must be 1. Got strides ${a} and dilations '${m}'`);let f=I.computeConv2DInfo(n.shape,s.shape,a,m,i,l,!0),{filterHeight:d,filterWidth:g,dilationHeight:h,dilationWidth:x,padInfo:b}=f,N=b.left,w=b.top,E=f.outChannels/f.inChannels,$=new It(f.outShape,n.dtype),R=e.data.get(n.dataId).values,A=e.data.get(s.dataId).values,_=$.values;for(let F=0;F<f.batchSize;++F){let O=F*u[0],L=F*$.strides[0];for(let B=0;B<f.outHeight;++B){let M=L+B*$.strides[1],V=B*f.strideHeight-w;for(let G=0;G<d;++G){let U=V+G*h;if(U<0||U>=f.inHeight)continue;let z=G*p[0],H=O+U*u[1];for(let j=0;j<f.outWidth;++j){let X=M+j*$.strides[2],Q=j*f.strideWidth-N;for(let Y=0;Y<g;++Y){let tt=Q+Y*x;if(tt<0||tt>=f.inWidth)continue;let Z=z+Y*p[1],ot=H+tt*f.inChannels,lt=X,ft=Z;for(let pt=0;pt<f.inChannels;++pt){let bt=R[ot+pt];for(let Ct=0;Ct<E;++Ct)_[lt+Ct]+=bt*A[ft+Ct];lt+=E,ft+=E}}}}}}return e.makeTensorInfo($.shape,$.dtype,$.values)}var JS={kernelName:Js,backendName:"cpu",kernelFunc:bh};function iL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,dy:s}=t,{strides:a,dilations:i,pad:c,dimRoundingMode:l,filterShape:u}=o;W([n,s],"depthwiseConv2dNativeBackpropFilter");let p=I.computeConv2DInfo(n.shape,u,a,i,c,l,!0),{strideHeight:m,strideWidth:f,filterHeight:d,filterWidth:g}=p,h=new It(p.filterShape,"float32"),x=p.padInfo.left,b=p.padInfo.top,N=p.outChannels/p.inChannels,w=e.data.get(n.dataId).values,E=new It(n.shape,n.dtype,w),$=e.data.get(s.dataId).values,R=new It(s.shape,s.dtype,$);for(let A=0;A<d;++A){let _=Math.max(0,Math.ceil((b-A)/m)),F=Math.min(p.outHeight,(p.inHeight+b-A)/m);for(let O=0;O<g;++O){let L=Math.max(0,Math.ceil((x-O)/f)),B=Math.min(p.outWidth,(p.inWidth+x-O)/f);for(let M=0;M<p.outChannels;++M){let V=Math.trunc(M/N),G=M%N,U=0;for(let z=0;z<p.batchSize;++z)for(let H=_;H<F;++H){let j=A+H*m-b;for(let X=L;X<B;++X){let Q=O+X*f-x;U+=E.get(z,j,Q,V)*R.get(z,H,X,M)}}h.set(U,A,O,V,G)}}}return e.makeTensorInfo(h.shape,h.dtype,h.values)}var tw={kernelName:ta,backendName:"cpu",kernelFunc:iL};function cL(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,filter:s}=t,{strides:a,dilations:i,pad:c,dimRoundingMode:l,inputShape:u}=o;W([n,s],"depthwiseConv2DNativeBackpropInput");let p=y.computeStrides(n.shape),m=y.computeStrides(s.shape),f=I.computeConv2DInfo(u,s.shape,a,i,c,l,!0),d=new It(f.inShape,"float32"),g=d.values,[h,x,b]=d.strides,N=e.data.get(n.dataId).values,[w,E,$]=p,R=e.data.get(s.dataId).values,[A,_,F]=m,{batchSize:O,filterHeight:L,filterWidth:B,inChannels:M,inHeight:V,inWidth:G,outChannels:U,outHeight:z,outWidth:H,strideHeight:j,strideWidth:X}=f,Q=L-1-f.padInfo.top,Y=B-1-f.padInfo.left,tt=U/M;for(let Z=0;Z<O;++Z)for(let ot=0;ot<M;++ot)for(let lt=0;lt<V;++lt){let ft=lt-Q,pt=Math.max(0,Math.ceil(ft/j)),bt=Math.min(z,(L+ft)/j);for(let Ct=0;Ct<G;++Ct){let Dt=Ct-Y,Lt=Math.max(0,Math.ceil(Dt/X)),Jt=Math.min(H,(B+Dt)/X),Bt=0;for(let Ft=pt;Ft<bt;++Ft){let Zt=Ft*j-ft;for(let Ht=Lt;Ht<Jt;++Ht){let Hr=Ht*X-Dt,he=w*Z+E*Ft+$*Ht,lo=A*(L-1-Zt)+_*(B-1-Hr)+F*ot;for(let Ze=0;Ze<tt;++Ze){let Wo=ot*tt+Ze,gr=N[he+Wo],Kr=R[lo+Ze];Bt+=gr*Kr}}}g[h*Z+x*lt+b*Ct+ot]=Bt}}return e.makeTensorInfo(d.shape,d.dtype,d.values)}var ew={kernelName:ea,backendName:"cpu",kernelFunc:cL};function lL(r){let{inputs:t,backend:e}=r,{x:o}=t,n=y.sizeFromShape(o.shape),s=e.data.get(o.dataId).values,a=rt([n,n],o.dtype),i=a.values;for(let l=0;l<s.length;l++)i[l*n+l]=s[l];let c=[...o.shape,...o.shape];return e.makeTensorInfo(c,a.dtype,a.values)}var rw={kernelName:ra,backendName:"cpu",kernelFunc:lL};var ow={kernelName:oa,backendName:"cpu",kernelFunc:({inputs:r,backend:t,attrs:e})=>{let{x:o,filter:n}=r,{strides:s,pad:a,dilations:i}=e,c=t,l=c.data.get(o.dataId).values,u=o.shape.length,p=c.data.get(n.dataId).values,m=n.shape.length,{batchSize:f,inHeight:d,inWidth:g,inChannels:h,outHeight:x,outWidth:b,padInfo:N,strideHeight:w,strideWidth:E,filterHeight:$,filterWidth:R,dilationHeight:A,dilationWidth:_,outShape:F}=I.computeDilation2DInfo(o.shape,n.shape,s,a,"NHWC",i),O=y.sizeFromShape(F),L=F.length,B=y.getArrayFromDType(o.dtype,O);for(let V=0;V<f;++V)for(let G=0;G<x;++G){let U=G*w-N.top;for(let z=0;z<b;++z){let H=z*E-N.left;for(let j=0;j<h;++j){let X=Number.MIN_SAFE_INTEGER;for(let Y=0;Y<$;++Y){let tt=U+Y*A;if(tt>=0&&tt<d)for(let Z=0;Z<R;++Z){let ot=H+Z*_;if(ot>=0&&ot<g){let lt=y.locToIndex([V,tt,ot,j],u,y.computeStrides(o.shape)),ft=y.locToIndex([Y,Z,j],m,y.computeStrides(n.shape)),pt=l[lt]+p[ft];pt>X&&(X=pt)}}}let Q=y.locToIndex([V,G,z,j],L,y.computeStrides(F));B[Q]=X}}}return{dataId:c.write(y.toTypedArray(B,o.dtype),F,o.dtype),shape:F,dtype:o.dtype}}};var nw={kernelName:Df,backendName:"cpu",kernelFunc:({inputs:r,backend:t,attrs:e})=>{let{x:o,filter:n,dy:s}=r,{strides:a,pad:i,dilations:c}=e,l=t,u=y.toNestedArray(o.shape,l.data.get(o.dataId).values),p=y.toNestedArray(n.shape,l.data.get(n.dataId).values),{batchSize:m,inHeight:f,inWidth:d,inChannels:g,outHeight:h,outWidth:x,padInfo:b,strideHeight:N,strideWidth:w,filterHeight:E,filterWidth:$,dilationHeight:R,dilationWidth:A,outShape:_}=I.computeDilation2DInfo(o.shape,n.shape,a,i,"NHWC",c);y.assert(s.rank===_.length,()=>`Error in ${Df}, dy must have the same rank as output ${_.length}, but got ${s.rank}`);let F=y.toNestedArray(_,l.data.get(s.dataId).values),O=y.makeZerosNestedTypedArray(n.shape,n.dtype);for(let B=0;B<m;++B)for(let M=0;M<h;++M){let V=M*N-b.top;for(let G=0;G<x;++G){let U=G*w-b.left;for(let z=0;z<g;++z){let H=Number.MIN_SAFE_INTEGER,j=0,X=0;for(let Q=0;Q<E;++Q){let Y=V+Q*R;if(Y>=0&&Y<f)for(let tt=0;tt<$;++tt){let Z=U+tt*A;if(Z>=0&&Z<d){let ot=u[B][Y][Z][z]+p[Q][tt][z];ot>H&&(H=ot,j=Q,X=tt)}}}O[j][X][z]+=F[B][M][G][z]}}}return{dataId:l.write(y.toTypedArray(O,o.dtype),n.shape,n.dtype),shape:n.shape,dtype:n.dtype}}};var sw={kernelName:Af,backendName:"cpu",kernelFunc:({inputs:r,backend:t,attrs:e})=>{let{x:o,filter:n,dy:s}=r,{strides:a,pad:i,dilations:c}=e,l=t,u=y.toNestedArray(o.shape,l.data.get(o.dataId).values),p=y.toNestedArray(n.shape,l.data.get(n.dataId).values),{batchSize:m,inHeight:f,inWidth:d,inChannels:g,outHeight:h,outWidth:x,padInfo:b,strideHeight:N,strideWidth:w,filterHeight:E,filterWidth:$,dilationHeight:R,dilationWidth:A,outShape:_}=I.computeDilation2DInfo(o.shape,n.shape,a,i,"NHWC",c);y.assert(s.rank===_.length,()=>`Error in ${Af}, dy must have the same rank as output ${_.length}, but got ${s.rank}`);let F=y.toNestedArray(_,l.data.get(s.dataId).values),O=y.makeZerosNestedTypedArray(o.shape,o.dtype);for(let B=0;B<m;++B)for(let M=0;M<h;++M){let V=M*N-b.top;for(let G=0;G<x;++G){let U=G*w-b.left;for(let z=0;z<g;++z){let H=Number.MIN_SAFE_INTEGER,j=V<0?0:V,X=U<0?0:U;for(let Q=0;Q<E;++Q){let Y=V+Q*R;if(Y>=0&&Y<f)for(let tt=0;tt<$;++tt){let Z=U+tt*A;if(Z>=0&&Z<d){let ot=u[B][Y][Z][z]+p[Q][tt][z];ot>H&&(H=ot,j=Y,X=Z)}}}O[B][j][X][z]+=F[B][M][G][z]}}}return{dataId:l.write(y.toTypedArray(O,o.dtype),o.shape,o.dtype),shape:o.shape,dtype:o.dtype}}};function uL(r){let{inputs:t,backend:e,attrs:o}=r,{image:n}=t,{canvas:s,options:a}=o,{contextOptions:i,imageOptions:c}=a||{},l=c?.alpha||1,u=i?.contextType||"2d";if(u!=="2d")throw new Error(`Context type ${i.contextType} is not supported by the CPU backend.`);let p=s.getContext(u,i?.contextAttributes||{});if(p==null)throw new Error(`Could not get the context with ${u} type.`);let[m,f]=n.shape.slice(0,2),d=n.shape.length===2?1:n.shape[2],g=e.data.get(n.dataId).values,h=n.dtype==="float32"?255:1,x=new Uint8ClampedArray(f*m*4);for(let N=0;N<m*f;++N){let w=[0,0,0,255*l];for(let $=0;$<d;$++){let R=g[N*d+$];if(n.dtype==="float32"){if(R<0||R>1)throw new Error(`Tensor values for a float32 Tensor must be in the range [0 - 1] but encountered ${R}.`)}else if(n.dtype==="int32"&&(R<0||R>255))throw new Error(`Tensor values for a int32 Tensor must be in the range [0 - 255] but encountered ${R}.`);d===1?(w[0]=R*h,w[1]=R*h,w[2]=R*h):w[$]=R*h}let E=N*4;x[E+0]=Math.round(w[0]),x[E+1]=Math.round(w[1]),x[E+2]=Math.round(w[2]),x[E+3]=Math.round(w[3])}s.width=f,s.height=m;let b=new ImageData(x,f,m);return p.putImageData(b,0,0),n}var aw={kernelName:Pg,backendName:"cpu",kernelFunc:uL};function no(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o;W(n,"sum");let i;n.dtype==="bool"?i=mr({inputs:{x:n},backend:e,attrs:{dtype:"int32"}}):i=Ce({inputs:{x:n},backend:e});let c=i.shape.length,l=y.parseAxisParam(s,i.shape),u=I.getAxesPermutation(l,c),p=l,m=i;u!=null&&(m=zt({inputs:{x:i},backend:e,attrs:{perm:u}}),p=I.getInnerMostAxes(p.length,c)),I.assertAxesAreInnerMostDims("sum",p,m.shape.length);let[f,d]=I.computeOutAndReduceShapes(m.shape,p),g=I.upcastType(m.dtype,"int32"),h=ki(e,f,g),x=y.sizeFromShape(d),b=e.data.get(h.dataId).values,N=e.data.get(m.dataId).values;for(let w=0;w<b.length;++w){let E=w*x,$=0;for(let R=0;R<x;++R)$+=N[E+R];b[w]=$}if(a){let w=I.expandShapeToKeepDim(h.shape,l),E=h;h=yt({inputs:{x:h},backend:e,attrs:{shape:w}}),e.disposeIntermediateTensorInfo(E)}return e.disposeIntermediateTensorInfo(i),u!=null&&e.disposeIntermediateTensorInfo(m),h}var iw={kernelName:"Sum",backendName:"cpu",kernelFunc:no};function pL(r){let{inputs:t,backend:e,attrs:o}=r,{equation:n}=o,s=t,{allDims:a,summedDims:i,idDims:c}=I.decodeEinsumEquation(n,s.length);I.checkEinsumDimSizes(a.length,c,s);let{path:l,steps:u}=I.getEinsumComputePath(i,c),p=u.length,m=null,f=a.length,d=[];for(let g=0;g<p;++g){for(let h of u[g]){let{permutationIndices:x,expandDims:b}=I.getEinsumPermutation(f,c[h]),N;I.isIdentityPermutation(x)?N=s[h]:(N=zt({inputs:{x:s[h]},backend:e,attrs:{perm:x}}),d.push(N));let w=N.shape.slice();for(let E=0;E<b.length;++E)w.splice(b[E],0,1);y.arraysEqual(N.shape,w)||(N=yt({inputs:{x:N},backend:e,attrs:{shape:w}}),d.push(N)),m===null?m=N:(m=ms({inputs:{a:N,b:m},backend:e}),d.push(m))}g<p-1&&(l[g]>=0&&(m=no({inputs:{x:m},backend:e,attrs:{axis:l[g]-(a.length-f),keepDims:!1}}),d.push(m)),f--)}for(let g of d)g!==m&&e.disposeIntermediateTensorInfo(g);return m}var cw={kernelName:na,backendName:"cpu",kernelFunc:pL};function mL(r){let{inputs:t,backend:e}=r,{dy:o,y:n}=t;W([o,n],"eluGrad");let s=new Float32Array(y.sizeFromShape(n.shape)),a=e.data.get(n.dataId).values,i=e.data.get(o.dataId).values;for(let c=0;c<a.length;++c){let l=a[c];l>=0?s[c]=i[c]:s[c]=i[c]*(l+1)}return e.makeTensorInfo(n.shape,"float32",s)}var lw={kernelName:pl,backendName:"cpu",kernelFunc:mL};var fL=I.ERF_P,dL=I.ERF_A1,hL=I.ERF_A2,gL=I.ERF_A3,xL=I.ERF_A4,yL=I.ERF_A5,bL=it("Erf",r=>{let t=Math.sign(r),e=Math.abs(r),o=1/(1+fL*e);return t*(1-((((yL*o+xL)*o+gL)*o+hL)*o+dL)*o*Math.exp(-e*e))}),uw={kernelName:"Erf",backendName:"cpu",kernelFunc:bL};function _i(r){let{inputs:t,backend:e,attrs:o}=r,{input:n}=t,{dim:s}=o,a=n.shape.length,i=n.shape.slice(),c=s;return s<0&&(y.assert(-(a+1)<=s,()=>`Axis must be in the interval [${-(a+1)}, ${a}]`),c=a+s+1),i.splice(c,0,1),yt({inputs:{x:n},backend:e,attrs:{shape:i}})}var pw={kernelName:sa,backendName:"cpu",kernelFunc:_i};var CL=xt((r,t)=>r/t),Pc=Nt(nn,CL),Lc={kernelName:nn,backendName:"cpu",kernelFunc:Pc};function pp(r,t,e){let o=r.shape,n=o[0],s=o[1],a=e.data.get(r.dataId),i=a.complexTensorInfos.real,c=a.complexTensorInfos.imag,l=[n,s],u=y.sizeFromShape(l),p=y.getTypedArrayFromDType("float32",u),m=y.getTypedArrayFromDType("float32",u);for(let h=0;h<n;h++){let x=dr({inputs:{x:i},backend:e,attrs:{begin:[h,0],size:[1,s]}}),b=dr({inputs:{x:c},backend:e,attrs:{begin:[h,0],size:[1,s]}}),N=se({inputs:{real:x,imag:b},backend:e}),{real:w,imag:E}=SL(N,t,e),$=I.mergeRealAndImagArrays(w,E);for(let R=0;R<s;R++){let A=I.getComplexWithIndex($,R);p[h*s+R]=A.real,m[h*s+R]=A.imag}e.disposeIntermediateTensorInfo(x),e.disposeIntermediateTensorInfo(b),e.disposeIntermediateTensorInfo(N)}let f=e.makeTensorInfo(l,"float32",p),d=e.makeTensorInfo(l,"float32",m),g=se({inputs:{real:f,imag:d},backend:e});return e.disposeIntermediateTensorInfo(f),e.disposeIntermediateTensorInfo(d),g}function SL(r,t,e){let o=y.sizeFromShape(r.shape),n=e.data.get(r.dataId),s=e.data.get(n.complexTensorInfos.real.dataId).values,a=e.data.get(n.complexTensorInfos.imag.dataId).values;if(wL(o)){let i=Ch(s,a,o,t,e),c=[r.shape[0],r.shape[1]];if(t){let l=e.makeTensorInfo(c,"float32",i.real),u=e.makeTensorInfo(c,"float32",i.imag),p=e.makeTensorInfo([],"float32",y.createScalarValue(o,"float32")),m=Ce({inputs:{x:p},backend:e}),f=Lc.kernelFunc({inputs:{a:l,b:p},backend:e}),d=Lc.kernelFunc({inputs:{a:u,b:m},backend:e}),g=e.data.get(f.dataId).values,h=e.data.get(d.dataId).values;return e.disposeIntermediateTensorInfo(l),e.disposeIntermediateTensorInfo(u),e.disposeIntermediateTensorInfo(p),e.disposeIntermediateTensorInfo(m),e.disposeIntermediateTensorInfo(f),e.disposeIntermediateTensorInfo(d),{real:g,imag:h}}return i}else{let i=I.mergeRealAndImagArrays(s,a),c=NL(i,o,t);return I.splitRealAndImagArrays(c)}}function wL(r){return(r&r-1)===0}function Ch(r,t,e,o,n){if(e===1)return{real:r,imag:t};let s=I.mergeRealAndImagArrays(r,t),a=e/2,i=I.complexWithEvenIndex(s),c=i.real,l=i.imag,u=[c.length],p=n.makeTensorInfo(u,"float32",c),m=n.makeTensorInfo(u,"float32",l),f=se({inputs:{real:p,imag:m},backend:n}),d=I.complexWithOddIndex(s),g=d.real,h=d.imag,x=[g.length],b=n.makeTensorInfo(x,"float32",g),N=n.makeTensorInfo(x,"float32",h),w=se({inputs:{real:b,imag:N},backend:n}),E=Ch(c,l,a,o,n),$=E.real,R=E.imag,A=[$.length],_=n.makeTensorInfo(A,"float32",$),F=n.makeTensorInfo(A,"float32",R),O=se({inputs:{real:_,imag:F},backend:n}),L=Ch(g,h,a,o,n),B=L.real,M=L.imag,V=[B.length],G=n.makeTensorInfo(V,"float32",B),U=n.makeTensorInfo(V,"float32",M),z=se({inputs:{real:G,imag:U},backend:n}),H=I.exponents(e,o),j=[H.real.length],X=n.makeTensorInfo(j,"float32",H.real),Q=n.makeTensorInfo(j,"float32",H.imag),Y=se({inputs:{real:X,imag:Q},backend:n}),tt=ms({inputs:{a:Y,b:z},backend:n}),Z=Mr({inputs:{a:O,b:tt},backend:n}),ot=Fc({inputs:{a:O,b:tt},backend:n}),lt=pr({inputs:{input:Z},backend:n}),ft=pr({inputs:{input:ot},backend:n}),pt=zr({inputs:{input:Z},backend:n}),bt=zr({inputs:{input:ot},backend:n}),Ct=Fo({inputs:[lt,ft],backend:n,attrs:{axis:0}}),Dt=Fo({inputs:[pt,bt],backend:n,attrs:{axis:0}}),Lt=n.data.get(Ct.dataId).values,Jt=n.data.get(Dt.dataId).values;return n.disposeIntermediateTensorInfo(p),n.disposeIntermediateTensorInfo(m),n.disposeIntermediateTensorInfo(f),n.disposeIntermediateTensorInfo(b),n.disposeIntermediateTensorInfo(N),n.disposeIntermediateTensorInfo(w),n.disposeIntermediateTensorInfo(_),n.disposeIntermediateTensorInfo(F),n.disposeIntermediateTensorInfo(O),n.disposeIntermediateTensorInfo(G),n.disposeIntermediateTensorInfo(U),n.disposeIntermediateTensorInfo(z),n.disposeIntermediateTensorInfo(X),n.disposeIntermediateTensorInfo(Q),n.disposeIntermediateTensorInfo(Y),n.disposeIntermediateTensorInfo(tt),n.disposeIntermediateTensorInfo(Z),n.disposeIntermediateTensorInfo(ot),n.disposeIntermediateTensorInfo(lt),n.disposeIntermediateTensorInfo(pt),n.disposeIntermediateTensorInfo(ft),n.disposeIntermediateTensorInfo(bt),n.disposeIntermediateTensorInfo(Ct),n.disposeIntermediateTensorInfo(Dt),{real:Lt,imag:Jt}}function NL(r,t,e){let o=new Float32Array(t*2);for(let n=0;n<t;n++){let s=0,a=0;for(let i=0;i<t;i++){let c=I.exponent(n*i,t,e),l=I.getComplexWithIndex(r,i);s+=l.real*c.real-l.imag*c.imag,a+=l.real*c.imag+l.imag*c.real}e&&(s/=t,a/=t),I.assignToTypedArray(o,s,a,n)}return o}function TL(r){let{inputs:t,backend:e}=r,{input:o}=t,n=y.sizeFromShape(o.shape),s=o.shape[o.shape.length-1],a=n/s,i=yt({inputs:{x:o},backend:e,attrs:{shape:[a,s]}}),c=pp(i,!1,e),l=yt({inputs:{x:c},backend:e,attrs:{shape:o.shape}});return e.disposeIntermediateTensorInfo(i),e.disposeIntermediateTensorInfo(c),l}var mw={kernelName:"FFT",backendName:"cpu",kernelFunc:TL};function Bc(r){let{backend:t,attrs:e}=r,{shape:o,value:n,dtype:s}=e,a=s||y.inferDtype(n),i=y.getArrayFromDType(a,y.sizeFromShape(o));return IL(i,n,a),t.makeTensorInfo(o,a,i)}var fw={kernelName:aa,backendName:"cpu",kernelFunc:Bc};function IL(r,t,e){r.fill(t)}var dw={kernelName:ia,backendName:"cpu",kernelFunc:({inputs:r,attrs:t,backend:e})=>{let{image:o}=r,n=e,s=y.getTypedArrayFromDType(o.dtype,y.sizeFromShape(o.shape)),[a,i,c,l]=o.shape,u=n.data.get(o.dataId).values;for(let m=0;m<a;m++){let f=m*c*i*l;for(let d=0;d<i;d++){let g=d*(c*l);for(let h=0;h<c;h++){let x=h*l;for(let b=0;b<l;b++){let N=Math.round(c-h-1),w=f+g+x+b,E=u[w];if(N>=0&&N<c){let $=N*l,R=f+g+$+b;E=u[R]}s[w]=E}}}}return{dataId:n.write(s,o.shape,o.dtype),shape:o.shape,dtype:o.dtype}}};function vL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s,bias:a,preluActivationWeights:i}=t,{strides:c,pad:l,dataFormat:u,dilations:p,dimRoundingMode:m,activation:f,leakyreluAlpha:d}=o,g=yh({inputs:{x:n,filter:s},backend:e,attrs:{strides:c,pad:l,dataFormat:u,dilations:p,dimRoundingMode:m}});if(a){let h=g;if(u==="NCHW"&&a.shape.length===1&&a.shape[0]!==1){let x=yt({inputs:{x:a},backend:e,attrs:{shape:[a.shape[0],1,1]}});g=Mr({inputs:{a:g,b:x},backend:e}),e.disposeIntermediateTensorInfo(x)}else g=Mr({inputs:{a:g,b:a},backend:e});e.disposeIntermediateTensorInfo(h)}if(f){let h=g;if(u==="NCHW"&&f==="prelu"&&i.shape.length===1&&i.shape[0]!==1){let x=yt({inputs:{x:i},backend:e,attrs:{shape:[i.shape[0],1,1]}});g=fs(e,g,f,x,d),e.disposeIntermediateTensorInfo(x)}else g=fs(e,g,f,i,d);e.disposeIntermediateTensorInfo(h)}return g}var hw={kernelName:zn,backendName:"cpu",kernelFunc:vL};function kL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s,bias:a,preluActivationWeights:i}=t,{strides:c,pad:l,dataFormat:u,dilations:p,dimRoundingMode:m,activation:f,leakyreluAlpha:d}=o,g=bh({inputs:{x:n,filter:s},backend:e,attrs:{strides:c,pad:l,dataFormat:u,dilations:p,dimRoundingMode:m}});if(a){let h=g;g=Mr({inputs:{a:g,b:a},backend:e}),e.disposeIntermediateTensorInfo(h)}if(f){let h=g;g=fs(e,g,f,i,d),e.disposeIntermediateTensorInfo(h)}return g}var gw={kernelName:Wn,backendName:"cpu",kernelFunc:kL};function EL(r){let{inputs:t,backend:e}=r,{params:o,indices:n}=t,s=y.sizeFromShape(o.shape),a=n.shape,i=a[a.length-1],[c,l,u,p]=I.prepareAndValidate(o,n);if(l===0)return e.makeTensorInfo(c,o.dtype,[]);let m=e.data.get(n.dataId).values,f=e.bufferSync(o),d=Ku(m,f,o.dtype,l,i,u,p,o.shape,s);return e.makeTensorInfo(c,o.dtype,d.values)}var xw={kernelName:ua,backendName:"cpu",kernelFunc:EL};function $L(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,indices:s}=t,{axis:a,batchDims:i}=o;W([n,s],"gatherV2");let c=y.parseAxisParam(a,n.shape)[0],l=e.data.get(s.dataId).values,u=n.shape[c];for(let w=0;w<l.length;++w){let E=l[w];y.assert(E<=u-1&&E>=0,()=>`GatherV2: the index value ${E} is not in [0, ${u-1}]`)}let p=i;i==null&&(p=0);let m=y.sizeFromShape(s.shape),f=I.segment_util.collectGatherOpShapeInfo(n,s,c,p),d=yt({inputs:{x:n},backend:e,attrs:{shape:[f.batchSize,f.outerSize,f.dimSize,f.sliceSize]}}),g=yt({inputs:{x:s},backend:e,attrs:{shape:[f.batchSize,m/f.batchSize]}}),h=[f.batchSize,f.outerSize,m/f.batchSize,f.sliceSize],x=e.bufferSync(g),b=e.bufferSync(d),N=qu(b,x,h);return e.disposeIntermediateTensorInfo(d),e.disposeIntermediateTensorInfo(g),e.makeTensorInfo(f.outputShape,N.dtype,N.values)}var yw={kernelName:la,backendName:"cpu",kernelFunc:$L};function RL(r){let{inputs:t,backend:e}=r,{input:o}=t,n=y.sizeFromShape(o.shape),s=o.shape[o.shape.length-1],a=n/s,i=yt({inputs:{x:o},backend:e,attrs:{shape:[a,s]}}),c=pp(i,!0,e),l=yt({inputs:{x:c},backend:e,attrs:{shape:o.shape}});return e.disposeIntermediateTensorInfo(i),e.disposeIntermediateTensorInfo(c),l}var bw={kernelName:pa,backendName:"cpu",kernelFunc:RL};var AL=it(mn,r=>Number.isFinite(r)?1:0,"bool"),Cw={kernelName:mn,backendName:"cpu",kernelFunc:AL};var DL=it(fn,r=>Math.abs(r)===1/0?1:0,"bool"),Sw={kernelName:fn,backendName:"cpu",kernelFunc:DL};var _L=it(dn,r=>Number.isNaN(r)?1:0,"bool"),ww={kernelName:dn,backendName:"cpu",kernelFunc:_L};function FL(r){let{backend:t,attrs:e}=r,{start:o,stop:n,num:s}=e,a=ju(o,n,s);return t.makeTensorInfo([a.length],"float32",a)}var Nw={kernelName:da,backendName:"cpu",kernelFunc:FL};var OL=it(xn,r=>Math.log1p(r)),Tw={kernelName:xn,backendName:"cpu",kernelFunc:OL};var PL=xt((r,t)=>r&&t),LL=Nt(yn,PL,null,"bool"),Iw={kernelName:yn,backendName:"cpu",kernelFunc:LL};var BL=it(bn,r=>r?0:1,"bool"),vw={kernelName:bn,backendName:"cpu",kernelFunc:BL};var VL=xt((r,t)=>r||t),ML=Nt(Cn,VL,null,"bool"),kw={kernelName:Cn,backendName:"cpu",kernelFunc:ML};function zL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{depthRadius:s,bias:a,alpha:i,beta:c}=o;W(n,"LRN");let l=n.shape[3],u=l-1,p=e.data.get(n.dataId).values,m=y.sizeFromShape(n.shape),f=new Float32Array(m);function d(g){let h=g%l,x=g-h+Math.max(0,h-s),b=g-h+Math.min(h+s,u),N=0;for(;x<=b;x++){let w=p[x];N+=w*w}return N}for(let g=0;g<m;g++){let h=d(g),x=p[g]*Math.pow(a+i*h,-c);f[g]=x}return e.makeTensorInfo(n.shape,n.dtype,f)}var Ew={kernelName:"LRN",backendName:"cpu",kernelFunc:zL};function WL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,y:s,dy:a}=t,{depthRadius:i,bias:c,alpha:l,beta:u}=o;W(a,"LRNGrad");let p=y.sizeFromShape(a.shape),m=a.shape[3],f=e.data.get(a.dataId).values,d=e.data.get(n.dataId).values,g=e.data.get(s.dataId).values,h=new Float32Array(p),x=p;for(let b=0;b<x;b++){let N=b%m,w=b-N+Math.max(0,N-i),E=b-N+Math.min(m,N+i+1),$=0;for(let R=w;R<E;R++)$+=Math.pow(d[R],2);$=l*$+c;for(let R=w;R<E;R++){let A=-2*l*u*d[R]*g[b]/$;b===R&&(A+=Math.pow($,-u)),A*=f[b],h[R]+=A}}return e.makeTensorInfo(a.shape,n.dtype,h)}var $w={kernelName:ml,backendName:"cpu",kernelFunc:WL};function Sh(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{reductionIndices:s,keepDims:a}=o,i=e,c=n.shape,l=c.length,u=y.parseAxisParam(s,c),p=u,m=I.getAxesPermutation(p,l),f=i.data.get(n.dataId).values;if(m!=null){let w=new Array(l);for(let E=0;E<w.length;E++)w[E]=c[m[E]];f=Ri(f,c,n.dtype,m,w),p=I.getInnerMostAxes(p.length,l),c=w}W(n,"max"),I.assertAxesAreInnerMostDims("max",p,l);let[d,g]=I.computeOutAndReduceShapes(c,p),h=y.sizeFromShape(g),x=Xu(f,h,d,n.dtype),b=i.write(x,d,n.dtype),N=d;return a&&(N=I.expandShapeToKeepDim(d,u)),{dataId:b,shape:N,dtype:n.dtype}}var Rw={kernelName:"Max",backendName:"cpu",kernelFunc:Sh};function GL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t;W(n,"maxPool");let{filterSize:s,strides:a,pad:i,dimRoundingMode:c}=o,l=1;y.assert(I.eitherStridesOrDilationsAreOne(a,l),()=>`Error in maxPool: Either strides or dilations must be 1. Got strides ${a} and dilations '${l}'`);let u=I.computePool2DInfo(n.shape,s,a,l,i,c),p;if(u.filterWidth===1&&u.filterHeight===1&&y.arraysEqual(u.inShape,u.outShape))p=Ce({inputs:{x:n},backend:e});else{let m=e.data.get(n.dataId).values,f=y.computeStrides(n.shape),d=Di(m,n.shape,n.dtype,f,u,"max");p=e.makeTensorInfo(u.outShape,n.dtype,d.values)}return p}var Aw={kernelName:ha,backendName:"cpu",kernelFunc:GL};function UL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{filterSize:s,strides:a,pad:i,dimRoundingMode:c,dataFormat:l}=o;W(n,"maxPool3d");let u=I.computePool3DInfo(n.shape,s,a,1,i,c,l),p=e.data.get(n.dataId).values,m=up(p,n.shape,n.dtype,y.computeStrides(n.shape),u,"max");return e.makeTensorInfo(m.shape,"float32",m.values)}var Dw={kernelName:ga,backendName:"cpu",kernelFunc:UL};function HL(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,input:s}=t,{filterSize:a,strides:i,pad:c,dimRoundingMode:l}=o;W([n,s],"maxPool3DGrad");let u=I.computePool3DInfo(s.shape,a,i,1,c,l),p=e.bufferSync(s),m=kS(p,u),f=u.strideDepth,d=u.strideHeight,g=u.strideWidth,h=u.dilationDepth,x=u.dilationHeight,b=u.dilationWidth,N=u.effectiveFilterDepth,w=u.effectiveFilterHeight,E=u.effectiveFilterWidth,$=N-1-u.padInfo.front,R=E-1-u.padInfo.left,A=w-1-u.padInfo.top,_=rt(s.shape,"float32"),F=e.bufferSync(n);for(let O=0;O<u.batchSize;++O)for(let L=0;L<u.inChannels;++L)for(let B=0;B<u.inDepth;++B)for(let M=0;M<u.inHeight;++M)for(let V=0;V<u.inWidth;++V){let G=B-$,U=M-A,z=V-R,H=0;for(let j=0;j<N;j+=h){let X=(G+j)/f;if(!(X<0||X>=u.outDepth||Math.floor(X)!==X))for(let Q=0;Q<w;Q+=x){let Y=(U+Q)/d;if(!(Y<0||Y>=u.outHeight||Math.floor(Y)!==Y))for(let tt=0;tt<E;tt+=b){let Z=(z+tt)/g;if(Z<0||Z>=u.outWidth||Math.floor(Z)!==Z)continue;let ot=N*w*E-1-m.get(O,X,Y,Z,L),lt=j*w*E+Q*E+tt,ft=ot===lt?1:0;if(ft===0)continue;let pt=F.get(O,X,Y,Z,L);H+=pt*ft}}}_.set(H,O,B,M,V,L)}return e.makeTensorInfo(_.shape,_.dtype,_.values)}var _w={kernelName:dl,backendName:"cpu",kernelFunc:HL};function KL(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,input:s,output:a}=t,i=s;W([s,a],"maxPoolGrad");let{filterSize:c,strides:l,pad:u,dimRoundingMode:p}=o,m=I.computePool2DInfo(i.shape,c,l,1,u,p),f=e.data.get(i.dataId).values,d=rt(m.outShape,i.dtype,lp(f,i.shape,i.dtype,m).values),g=m.strideHeight,h=m.strideWidth,x=m.dilationHeight,b=m.dilationWidth,N=m.effectiveFilterHeight,w=m.effectiveFilterWidth,E=w-1-m.padInfo.left,$=N-1-m.padInfo.top,R=rt(i.shape,"float32"),A=e.data.get(n.dataId).values,_=rt(n.shape,"float32",A);for(let F=0;F<m.batchSize;++F)for(let O=0;O<m.inChannels;++O)for(let L=0;L<m.inHeight;++L)for(let B=0;B<m.inWidth;++B){let M=L-$,V=B-E,G=0;for(let U=0;U<N;U+=x){let z=(M+U)/g;if(!(z<0||z>=m.outHeight||Math.floor(z)!==z))for(let H=0;H<w;H+=b){let j=(V+H)/h;if(j<0||j>=m.outWidth||Math.floor(j)!==j)continue;let X=N*w-1-d.get(F,z,j,O),Q=U*w+H,Y=X===Q?1:0;if(Y===0)continue;let tt=_.get(F,z,j,O);G+=tt*Y}}R.set(G,F,L,B,O)}return e.makeTensorInfo(R.shape,R.dtype,R.values)}var Fw={kernelName:fl,backendName:"cpu",kernelFunc:KL};function Ow(r,t,e,o,n){let s=y.computeStrides(t),a=Di(r,t,e,s,n,"max"),i=lp(r,t,e,n,!0,o);return[a.values,i.values]}var Pw={kernelName:xa,backendName:"cpu",kernelFunc:({inputs:r,attrs:t,backend:e})=>{let{x:o}=r,{filterSize:n,strides:s,pad:a,includeBatchInIndex:i}=t,c=e;W(o,"MaxPoolWithArgmax");let l=c.data.get(o.dataId).values,u=I.computePool2DInfo(o.shape,n,s,[1,1],a),[p,m]=Ow(l,o.shape,o.dtype,i,u),f=c.write(p,u.outShape,o.dtype),d=c.write(m,u.outShape,o.dtype);return[{dataId:f,shape:u.outShape,dtype:o.dtype},{dataId:d,shape:u.outShape,dtype:"int32"}]}};function qL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o,i=y.parseAxisParam(s,n.shape),l=I.computeOutAndReduceShapes(n.shape,i)[1],u=y.sizeFromShape(l),p=[],m=e.makeTensorInfo([],"float32",new Float32Array([u]));p.push(m);let f=mr({inputs:{x:n},backend:e,attrs:{dtype:"float32"}});p.push(f);let d=Pc({inputs:{a:f,b:m},backend:e});p.push(d);let g=no({inputs:{x:d},backend:e,attrs:{axis:s,keepDims:a}});return p.forEach(h=>e.disposeIntermediateTensorInfo(h)),g}var Lw={kernelName:ya,backendName:"cpu",kernelFunc:qL};function jL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o;W(n,"min");let i=y.parseAxisParam(s,n.shape),c=i,l=I.getAxesPermutation(c,n.shape.length),u=n;l!=null&&(u=zt({inputs:{x:n},backend:e,attrs:{perm:l}}),c=I.getInnerMostAxes(c.length,n.shape.length)),I.assertAxesAreInnerMostDims("min",c,u.shape.length);let[p,m]=I.computeOutAndReduceShapes(u.shape,c),f=y.sizeFromShape(m),d=y.makeZerosTypedArray(y.sizeFromShape(p),u.dtype),g=e.data.get(u.dataId).values;for(let x=0;x<d.length;++x){let b=x*f,N=g[b];for(let w=0;w<f;++w){let E=g[b+w];(Number.isNaN(E)||E<N)&&(N=E)}d[x]=N}l!=null&&e.disposeIntermediateTensorInfo(u);let h=e.makeTensorInfo(p,u.dtype,d);if(a){let x=I.expandShapeToKeepDim(p,i),b=yt({inputs:{x:h},backend:e,attrs:{shape:x}});return e.disposeIntermediateTensorInfo(h),b}return h}var Bw={kernelName:"Min",backendName:"cpu",kernelFunc:jL};function XL(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{paddings:s,mode:a}=o;W(n,"mirrorPad");let i=s.map((N,w)=>N[0]+n.shape[w]+N[1]),c=s.map(N=>N[0]),l=s.map((N,w)=>N[0]+n.shape[w]),u=a==="reflect"?0:1,p=e.data.get(n.dataId).values,m=n.shape.length,f=y.computeStrides(n.shape),d=y.sizeFromShape(i),g=i.length,h=y.computeStrides(i),x=y.getTypedArrayFromDType(n.dtype,d);for(let N=0;N<d;N++){let w=y.indexToLoc(N,g,h);for(let $=0;$<g;$++)w[$]<c[$]?w[$]=c[$]*2-w[$]-u:w[$]>=l[$]&&(w[$]=(l[$]-1)*2-w[$]+u);w=w.map(($,R)=>$-c[R]);let E=y.locToIndex(w,m,f);x[N]=p[E]}return{dataId:e.write(x,i,n.dtype),shape:i,dtype:n.dtype}}var Vw={kernelName:ba,backendName:"cpu",kernelFunc:XL};var YL=xt(((r,t)=>{let e=r%t;return r<0&&t<0||r>=0&&t>=0?e:(e+t)%t})),ZL=Nt("Mod",YL),Mw={kernelName:"Mod",backendName:"cpu",kernelFunc:ZL};var Ww=Sf(bd());function wh(r){let{inputs:t,backend:e,attrs:o}=r,{logits:n}=t,{dim:s}=o,a=n.shape.length,i=s;if(i===-1&&(i=a-1),i!==a-1)throw Error(`Softmax along a non-last dimension is not yet supported. Logits was rank ${a} and dim was ${i}`);let c=y.parseAxisParam([i],n.shape),l=Sh({inputs:{x:n},backend:e,attrs:{reductionIndices:c,keepDims:!1}}),u=I.expandShapeToKeepDim(l.shape,c),p=yt({inputs:{x:l},backend:e,attrs:{shape:u}}),m=Fc({inputs:{a:n,b:p},backend:e}),f=Gd({inputs:{x:m},backend:e}),d=no({inputs:{x:f},backend:e,attrs:{axis:c,keepDims:!1}}),g=yt({inputs:{x:d},backend:e,attrs:{shape:u}}),h=Pc({inputs:{a:f,b:g},backend:e});return e.disposeIntermediateTensorInfo(l),e.disposeIntermediateTensorInfo(p),e.disposeIntermediateTensorInfo(m),e.disposeIntermediateTensorInfo(f),e.disposeIntermediateTensorInfo(d),e.disposeIntermediateTensorInfo(g),h}var zw={kernelName:Ka,backendName:"cpu",kernelFunc:wh};function QL(r){let{inputs:t,backend:e,attrs:o}=r,{logits:n}=t,{numSamples:s,seed:a,normalized:i}=o;W(n,"multinomial");let c=i?n:wh({inputs:{logits:n},backend:e,attrs:{dim:-1}}),l=c.shape[0],u=c.shape[1],p=e.data.get(c.dataId).values,m=[l,s],f=y.makeZerosTypedArray(y.sizeFromShape(m),"int32");for(let d=0;d<l;++d){let g=d*u,h=new Float32Array(u-1);h[0]=p[g];for(let N=1;N<h.length;++N)h[N]=h[N-1]+p[g+N];let x=Ww.alea(a.toString()),b=d*s;for(let N=0;N<s;++N){let w=x();f[b+N]=h.length;for(let E=0;E<h.length;E++)if(w<h[E]){f[b+N]=E;break}}}return i||e.disposeIntermediateTensorInfo(c),e.makeTensorInfo(m,"int32",f)}var Gw={kernelName:Ca,backendName:"cpu",kernelFunc:QL};var JL=be.nonMaxSuppressionV3Impl;function t3(r){let{inputs:t,backend:e,attrs:o}=r,{boxes:n,scores:s}=t,{maxOutputSize:a,iouThreshold:i,scoreThreshold:c}=o;W(n,"NonMaxSuppression");let l=e.data.get(n.dataId).values,u=e.data.get(s.dataId).values,{selectedIndices:p}=JL(l,u,a,i,c);return e.makeTensorInfo([p.length],"int32",new Int32Array(p))}var Uw={kernelName:Sa,backendName:"cpu",kernelFunc:t3};var e3=be.nonMaxSuppressionV4Impl;function r3(r){let{inputs:t,backend:e,attrs:o}=r,{boxes:n,scores:s}=t,{maxOutputSize:a,iouThreshold:i,scoreThreshold:c,padToMaxOutputSize:l}=o;W(n,"NonMaxSuppressionPadded");let u=e.data.get(n.dataId).values,p=e.data.get(s.dataId).values,{selectedIndices:m,validOutputs:f}=e3(u,p,a,i,c,l);return[e.makeTensorInfo([m.length],"int32",new Int32Array(m)),e.makeTensorInfo([],"int32",new Int32Array([f]))]}var Hw={kernelName:wa,backendName:"cpu",kernelFunc:r3};var o3=be.nonMaxSuppressionV5Impl;function n3(r){let{inputs:t,backend:e,attrs:o}=r,{boxes:n,scores:s}=t,{maxOutputSize:a,iouThreshold:i,scoreThreshold:c,softNmsSigma:l}=o;W(n,"NonMaxSuppressionWithScore");let u=e.data.get(n.dataId).values,p=e.data.get(s.dataId).values,m=a,f=i,d=c,g=l,{selectedIndices:h,selectedScores:x}=o3(u,p,m,f,d,g);return[e.makeTensorInfo([h.length],"int32",new Int32Array(h)),e.makeTensorInfo([x.length],"float32",new Float32Array(x))]}var Kw={kernelName:Na,backendName:"cpu",kernelFunc:n3};function s3(r){let{inputs:t,backend:e,attrs:o}=r,{indices:n}=t,{dtype:s,depth:a,onValue:i,offValue:c}=o;W(n,"oneHot");let l=y.sizeFromShape(n.shape),u=new Float32Array(l*a);u.fill(c);let p=e.data.get(n.dataId).values;for(let m=0;m<l;++m)p[m]>=0&&p[m]<a&&(u[m*a+p[m]]=i);return e.makeTensorInfo([...n.shape,a],s,u)}var qw={kernelName:Ia,backendName:"cpu",kernelFunc:s3};function Vc(r){let{inputs:t,backend:e}=r,{x:o}=t;if(o.dtype==="string")throw new Error("zerosLike is not supported for string tensors");if(o.dtype==="complex64"){let n=pr({inputs:{input:o},backend:e}),s=Vc({inputs:{x:n},backend:e}),a=zr({inputs:{input:o},backend:e}),i=Vc({inputs:{x:a},backend:e}),c=se({inputs:{real:s,imag:i},backend:e});return e.disposeIntermediateTensorInfo(n),e.disposeIntermediateTensorInfo(s),e.disposeIntermediateTensorInfo(a),e.disposeIntermediateTensorInfo(i),c}else return Bc({backend:e,attrs:{shape:o.shape,value:0,dtype:o.dtype}})}var jw={kernelName:ii,backendName:"cpu",kernelFunc:Vc};function Xw(r){let{inputs:t,backend:e}=r,{x:o}=t;if(o.dtype==="string")throw new Error("onesLike is not supported for string tensors");if(o.dtype==="complex64"){let n=pr({inputs:{input:o},backend:e}),s=Xw({inputs:{x:n},backend:e}),a=zr({inputs:{input:o},backend:e}),i=Vc({inputs:{x:a},backend:e}),c=se({inputs:{real:s,imag:i},backend:e});return e.disposeIntermediateTensorInfo(n),e.disposeIntermediateTensorInfo(s),e.disposeIntermediateTensorInfo(a),e.disposeIntermediateTensorInfo(i),c}else return Bc({backend:e,attrs:{shape:o.shape,value:1,dtype:o.dtype}})}var Yw={kernelName:Ta,backendName:"cpu",kernelFunc:Xw};function Nh(r){let{inputs:t,backend:e,attrs:o}=r,{axis:n}=o;if(t.length===1)return _i({inputs:{input:t[0]},backend:e,attrs:{dim:n}});let s=t[0].shape,a=t[0].dtype;t.forEach(u=>{y.assertShapesMatch(s,u.shape,"All tensors passed to stack must have matching shapes"),y.assert(a===u.dtype,()=>"All tensors passed to stack must have matching dtypes")});let i=[],c=t.map(u=>{let p=_i({inputs:{input:u},backend:e,attrs:{dim:n}});return i.push(p),p}),l=Fo({inputs:c,backend:e,attrs:{axis:n}});return i.forEach(u=>e.disposeIntermediateTensorInfo(u)),l}var Zw={kernelName:va,backendName:"cpu",kernelFunc:Nh};function a3(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{paddings:s,constantValue:a}=o;W(n,"pad");let i=s.map((b,N)=>b[0]+n.shape[N]+b[1]),c=s.map(b=>b[0]),l=e.data.get(n.dataId).values,u=y.sizeFromShape(n.shape),p=n.shape.length,m=y.computeStrides(n.shape),f=y.sizeFromShape(i),d=i.length,g=y.computeStrides(i),h=y.getTypedArrayFromDType(n.dtype,f);a!==0&&h.fill(a);for(let b=0;b<u;b++){let w=y.indexToLoc(b,p,m).map(($,R)=>$+c[R]),E=y.locToIndex(w,d,g);h[E]=l[b]}return{dataId:e.write(h,i,n.dtype),shape:i,dtype:n.dtype}}var mp={kernelName:ka,backendName:"cpu",kernelFunc:a3};var i3=xt((r,t)=>Math.pow(r,t)),c3=Nt("Pow",i3),Qw={kernelName:"Pow",backendName:"cpu",kernelFunc:c3};function l3(r){let{inputs:t,backend:e,attrs:o}=r,{paramsNestedSplits:n,paramsDenseValues:s,indices:a}=t,{outputRaggedRank:i}=o,c=n.map(x=>e.data.get(x.dataId).values),l=n.map(x=>x.shape),u=e.data.get(s.dataId).values,p=e.data.get(a.dataId).values,[m,f,d]=Yu(c,l,u,s.shape,s.dtype,p,a.shape,i),g=m.map(x=>e.makeTensorInfo([x.length],"int32",x)),h=e.makeTensorInfo(d,s.dtype,f);return g.concat([h])}var Jw={kernelName:Ra,backendName:"cpu",kernelFunc:l3};function u3(r){let{inputs:t,backend:e}=r,{starts:o,limits:n,deltas:s}=t,a=e.data.get(o.dataId).values,i=e.data.get(n.dataId).values,c=e.data.get(s.dataId).values,[l,u]=Zu(a,o.shape,o.dtype,i,n.shape,c,s.shape),p=e.makeTensorInfo([l.length],"int32",l),m=e.makeTensorInfo([u.length],o.dtype,u);return[p,m]}var tN={kernelName:Aa,backendName:"cpu",kernelFunc:u3};function p3(r){let{inputs:t,backend:e,attrs:o}=r,{shape:n,values:s,defaultValue:a,rowPartitionTensors:i}=t,{rowPartitionTypes:c}=o,l=e.data.get(n.dataId).values,u=e.data.get(s.dataId).values,p=e.data.get(a.dataId).values,m=i.map(h=>e.data.get(h.dataId).values),f=i.map(h=>h.shape),[d,g]=Qu(l,n.shape,u,s.shape,s.dtype,p,a.shape,m,f,c);return e.makeTensorInfo(d,s.dtype,g)}var eN={kernelName:Da,backendName:"cpu",kernelFunc:p3};function m3(r){let{backend:t,attrs:e}=r,{start:o,stop:n,dtype:s,step:a}=e,i=Ju(o,n,a,s);return t.makeTensorInfo([i.length],s,i)}var rN={kernelName:_a,backendName:"cpu",kernelFunc:m3};var f3=it(In,r=>1/r),oN={kernelName:In,backendName:"cpu",kernelFunc:f3};function d3(r){let{inputs:t,backend:e,attrs:o}=r,{images:n}=t,{alignCorners:s,halfPixelCenters:a,size:i}=o;W(n,"resizeBilinear");let c=y.computeStrides(n.shape),[l,u]=i,[p,m,f,d]=n.shape,g=e.data.get(n.dataId).values,h=new Float32Array(y.sizeFromShape([p,l,u,d])),x=[s&&l>1?m-1:m,s&&u>1?f-1:f],b=[s&&l>1?l-1:l,s&&u>1?u-1:u],N=0,w=x[0]/b[0],E=x[1]/b[1];for(let $=0;$<p;$++)for(let R=0;R<l;R++){let A;a?A=w*(R+.5)-.5:A=w*R;let _=Math.max(0,Math.floor(A)),F=A-_,O=Math.min(m-1,Math.ceil(A)),L=$*c[0]+_*c[1],B=$*c[0]+O*c[1];for(let M=0;M<u;M++){let V;a?V=E*(M+.5)-.5:V=E*M;let G=Math.max(0,Math.floor(V)),U=V-G,z=Math.min(f-1,Math.ceil(V)),H=L+G*c[2],j=B+G*c[2],X=L+z*c[2],Q=B+z*c[2];for(let Y=0;Y<d;Y++){let tt=g[H+Y],Z=g[j+Y],ot=g[X+Y],lt=g[Q+Y],ft=tt+(ot-tt)*U,pt=Z+(lt-Z)*U,bt=ft+(pt-ft)*F;h[N++]=bt}}}return e.makeTensorInfo([p,l,u,d],"float32",h)}var nN={kernelName:La,backendName:"cpu",kernelFunc:d3};function h3(r){let{inputs:t,backend:e,attrs:o}=r,{images:n,dy:s}=t,{alignCorners:a}=o;W([s,n],"resizeBilinearGrad");let i=y.computeStrides(n.shape),[c,l,u,p]=n.shape,[,m,f]=s.shape,d=new Float32Array(c*l*u*p),g=[a&&m>1?l-1:l,a&&f>1?u-1:u],h=[a&&m>1?m-1:m,a&&f>1?f-1:f],x=g[0]/h[0],b=g[1]/h[1],N=e.data.get(s.dataId).values,w=0;for(let E=0;E<c;E++){let $=E*i[0];for(let R=0;R<m;R++){let A=R*x,_=Math.floor(A),F=Math.min(Math.ceil(A),l-1),O=$+_*i[1],L=$+F*i[1],B=A-_,M=1-B;for(let V=0;V<f;V++){let G=V*b,U=Math.floor(G),z=Math.min(Math.ceil(G),u-1),H=G-U,j=1-H,X=O+U*i[2],Q=O+z*i[2],Y=L+U*i[2],tt=L+z*i[2],Z=M*j,ot=M*H,lt=B*j,ft=B*H;for(let pt=0;pt<p;pt++){let bt=N[w++];d[X+pt]+=bt*Z,d[Q+pt]+=bt*ot,d[Y+pt]+=bt*lt,d[tt+pt]+=bt*ft}}}}return e.makeTensorInfo([c,u,l,p],"float32",d)}var sN={kernelName:gl,backendName:"cpu",kernelFunc:h3};function g3(r){let{inputs:t,backend:e,attrs:o}=r,{images:n}=t,{alignCorners:s,halfPixelCenters:a,size:i}=o;W(n,"resizeNearestNeighbor");let c=y.computeStrides(n.shape),[l,u]=i,[p,m,f,d]=n.shape,g=e.data.get(n.dataId).values,h=new Float32Array(p*l*u*d),x=[s&&l>1?m-1:m,s&&u>1?f-1:f],b=[s&&l>1?l-1:l,s&&u>1?u-1:u],N=x[0]/b[0],w=x[1]/b[1],E=0;for(let $=0;$<p;$++){let R=$*c[0];for(let A=0;A<l;A++){let _=a?N*(A+.5):N*A,F=Math.min(m-1,s?Math.round(_):Math.floor(_));a&&(F=Math.max(0,F));let O=R+F*c[1];for(let L=0;L<u;L++){let B=a?w*(L+.5):w*L,M=Math.min(f-1,s?Math.round(B):Math.floor(B));a&&(M=Math.max(0,M));let V=O+M*c[2];for(let G=0;G<d;G++){let U=g[V+G];h[E++]=U}}}}return e.makeTensorInfo([p,l,u,d],n.dtype,h)}var aN={kernelName:Pa,backendName:"cpu",kernelFunc:g3};function x3(r){let{inputs:t,backend:e,attrs:o}=r,{images:n,dy:s}=t,{alignCorners:a}=o;W([s,n],"resizeNearestNeighborGrad");let i=y.computeStrides(n.shape),c=y.computeStrides(s.shape),[l,u,p,m]=n.shape,[,f,d]=s.shape,g=new Float32Array(l*u*p*m),h=e.data.get(s.dataId).values,x=[a&&f>1?u-1:u,a&&d>1?p-1:p],b=[a&&f>1?f-1:f,a&&d>1?d-1:d],N=x[0]/b[0],w=x[1]/b[1],E=1/N,$=1/w,R=Math.ceil(E)*2+2,A=Math.ceil($)*2+2;for(let _=0;_<l;_++){let F=_*i[0];for(let O=0;O<u;O++){let L=F+O*i[1],B=Math.floor(O*E),M=Math.floor(B-R/2);for(let V=0;V<p;V++){let G=L+V*i[2],U=Math.floor(V*$),z=Math.floor(U-A/2);for(let H=0;H<m;H++){let j=0;for(let X=0;X<R;X++){let Q=X+M;if(Q<0||Q>=f)continue;let Y=F+Q*c[1],tt=Q*N,Z=Math.min(u-1,a?Math.round(tt):Math.floor(tt));if(O===Z)for(let ot=0;ot<A;ot++){let lt=ot+z;if(lt<0||lt>=d)continue;let ft=Y+lt*c[2],pt=lt*w,bt=Math.min(p-1,a?Math.round(pt):Math.floor(pt));V===bt&&(j+=h[ft+H])}}g[G+H]=j}}}}return e.makeTensorInfo(n.shape,n.dtype,g)}var iN={kernelName:hl,backendName:"cpu",kernelFunc:x3};function y3(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{dims:s}=o;W(n,"reverse");let a=n.shape.length,i=y.parseAxisParam(s,n.shape);if(a===0)return Ce({inputs:{x:n},backend:e});let c=new It(n.shape,n.dtype),l=e.bufferSync(n);for(let u=0;u<c.size;u++){let p=c.indexToLoc(u),m=p.slice();i.forEach(f=>m[f]=n.shape[f]-1-m[f]),c.set(l.get(...m),...p)}return e.makeTensorInfo(c.shape,c.dtype,c.values)}var cN={kernelName:Ba,backendName:"cpu",kernelFunc:y3};var lN={kernelName:ci,backendName:"cpu",kernelFunc:({inputs:r,attrs:t,backend:e})=>{let{image:o}=r,{radians:n,fillValue:s,center:a}=t,i=e,c=y.getTypedArrayFromDType(o.dtype,y.sizeFromShape(o.shape)),[l,u,p,m]=o.shape,[f,d]=I.getImageCenter(a,u,p),g=255,h=Math.sin(n),x=Math.cos(n),b=i.data.get(o.dataId).values;for(let w=0;w<l;w++){let E=w*p*u*m;for(let $=0;$<u;$++){let R=$*(p*m);for(let A=0;A<p;A++){let _=A*m;for(let F=0;F<m;F++){let O=[l,$,A,F],L=O[2],B=O[1],M=(L-f)*x-(B-d)*h,V=(L-f)*h+(B-d)*x;M=Math.round(M+f),V=Math.round(V+d);let G=s;if(typeof s!="number"&&(F===3?G=g:G=s[F]),M>=0&&M<p&&V>=0&&V<u){let z=V*(p*m),H=M*m,j=E+z+H+F;G=b[j]}let U=E+R+_+F;c[U]=G}}}}return{dataId:i.write(c,o.shape,o.dtype),shape:o.shape,dtype:o.dtype}}};var b3=it(En,r=>{let t=Math.floor(r);return r-t<.5?Math.floor(r):r-t>.5?Math.ceil(r):t%2===0?t:t+1}),uN={kernelName:En,backendName:"cpu",kernelFunc:b3};function C3(r){let{inputs:t,backend:e,attrs:o}=r,{indices:n,updates:s}=t,{shape:a}=o,{sliceRank:i,numUpdates:c,sliceSize:l,strides:u,outputSize:p}=I.calculateShapes(s,n,a),m=!0,f=e.bufferSync(n),d=e.bufferSync(s),g=Sr(f,d,a,p,l,c,i,u,0,m);return e.makeTensorInfo(a,g.dtype,g.values)}var pN={kernelName:Va,backendName:"cpu",kernelFunc:C3};function S3(r,t){let e=0,o=r.length,n=0;for(;e<o;)n=Math.floor((e+o)/2),r[n]<t?e=n+1:o=n;return o}function w3(r,t){let e=0,o=r.length,n=0;for(;e<o;)n=Math.floor((e+o)/2),r[n]<=t?e=n+1:o=n;return o}function mN(r,t,e,o,n,s){let a=y.getArrayFromDType("int32",e*n);for(let i=0;i<e;++i){let c=r.slice(i*o,(i+1)*o),l=i*n;for(let u=0;u<n;++u)a[l+u]=s==="left"?S3(c,t[u+l]):w3(c,t[u+l])}return a}function N3(r){let{inputs:t,backend:e,attrs:o}=r,{sortedSequence:n,values:s}=t,{side:a}=o,i=e.data.get(n.dataId).values,c=e.data.get(s.dataId).values,l=mN(i,c,n.shape[0],n.shape[1],s.shape[1],a);return e.makeTensorInfo(s.shape,"int32",l)}var fN={kernelName:za,backendName:"cpu",kernelFunc:N3};function T3(r){let{inputs:t,backend:e}=r,{condition:o,t:n,e:s}=t;W([o,n,s],"select");let a=o.shape.length,i=e.data.get(o.dataId).values,c=e.data.get(n.dataId).values,l=e.data.get(s.dataId).values,u=te(n.dtype,s.dtype),p=y.makeZerosTypedArray(y.sizeFromShape(n.shape),u),m=0,f=a===0||a>1||n.shape.length===1?1:y.sizeFromShape(n.shape.slice(1));for(let d=0;d<i.length;d++)for(let g=0;g<f;g++)i[d]===1?p[m++]=c[d]:p[m++]=l[d];return e.makeTensorInfo(n.shape,u,p)}var dN={kernelName:Wa,backendName:"cpu",kernelFunc:T3};var I3=I.SELU_SCALEALPHA,v3=I.SELU_SCALE,k3=it(Rn,r=>r>=0?v3*r:I3*(Math.exp(r)-1)),hN={kernelName:Rn,backendName:"cpu",kernelFunc:k3};var E3=it(Dn,r=>r<0?-1:r>0?1:0),gN={kernelName:Dn,backendName:"cpu",kernelFunc:E3};var $3=it("Sin",r=>Math.sin(r)),xN={kernelName:"Sin",backendName:"cpu",kernelFunc:$3};var R3=it(An,r=>Math.sinh(r)),yN={kernelName:An,backendName:"cpu",kernelFunc:R3};var A3=11920928955078125e-23,bN=Math.log(A3)+2,D3=it(Fn,r=>{let t=r>-bN,e=r<bN,o=Math.exp(r),n;return e?n=o:t?n=r:n=Math.log(1+o),n}),CN={kernelName:Fn,backendName:"cpu",kernelFunc:D3};function _3(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{blockShape:s,paddings:a}=o;W([n],"spaceToBatchND");let i=y.sizeFromShape(s),c=[[0,0]];c.push(...a);for(let $=1+s.length;$<n.shape.length;++$)c.push([0,0]);let l=mp.kernelFunc({inputs:{x:n},backend:e,attrs:{paddings:c,constantValue:0}}),u=I.getReshaped(l.shape,s,i,!1),p=I.getPermuted(u.length,s.length,!1),m=I.getReshapedPermuted(l.shape,s,i,!1),g=yt({inputs:{x:l},backend:e,attrs:{shape:u}}),b=zt({inputs:{x:g},backend:e,attrs:{perm:p}}),E=yt({inputs:{x:b},backend:e,attrs:{shape:m}});return e.disposeIntermediateTensorInfo(l),e.disposeIntermediateTensorInfo(g),e.disposeIntermediateTensorInfo(b),E}var SN={kernelName:Ua,backendName:"cpu",kernelFunc:_3};function F3(r){let{inputs:t,backend:e}=r,{indices:o,values:n,denseShape:s,defaultValue:a}=t;if(s.shape.length!==1)throw new Error(`Dense shape must be a vector, saw:
        ${s.shape}`);if(o.shape.length!==2)throw new Error(`Indices must be a matrix, saw:
        ${o.shape}`);if(n.shape.length!==1)throw new Error(`Values must be a vector, saw:
        ${n.shape}`);if(a.shape.length!==0)throw new Error(`Default value must be a scalar, saw:
        ${a.shape}`);let i=e.data.get(o.dataId).values,c=e.data.get(n.dataId).values,l=e.data.get(s.dataId).values,u=e.data.get(a.dataId).values[0],[p,m,f,d,g]=tp(i,o.shape,o.dtype,c,n.dtype,l,u);return[e.makeTensorInfo(m,o.dtype,p),e.makeTensorInfo([m[0]],n.dtype,f),e.makeTensorInfo([d.length],"bool",new Uint8Array(d.map(h=>Number(h)))),e.makeTensorInfo([g.length],o.dtype,new Int32Array(g))]}var wN={kernelName:qa,backendName:"cpu",kernelFunc:F3};function O3(r){let{inputs:t,backend:e}=r,{inputIndices:o,inputShape:n,newShape:s}=t;if(o.shape.length!==2)throw new Error(`Input indices should be a matrix but received shape
        ${o.shape}`);if(n.shape.length!==1)throw new Error(`Input shape should be a vector but received shape
        ${n.shape}`);if(s.shape.length!==1)throw new Error(`Target shape should be a vector but received shape ${s.shape}`);let a=Array.from(e.data.get(n.dataId).values),i=e.data.get(o.dataId).values,c=Array.from(e.data.get(s.dataId).values),[l,u,p]=ep(i,o.shape,o.dtype,a,c);return[e.makeTensorInfo(u,o.dtype,l),e.makeTensorInfo([p.length],s.dtype,new Int32Array(p))]}var NN={kernelName:ja,backendName:"cpu",kernelFunc:O3};function P3(r){let{inputs:t,backend:e}=r,{data:o,indices:n,segmentIds:s}=t;if(o.shape.length<1)throw new Error("Data should be at least 1 dimensional but received scalar");if(n.shape.length!==1)throw new Error(`Indices should be a vector but received shape
          ${n.shape}`);if(s.shape.length!==1)throw new Error(`Segment ids should be a vector but received shape
          ${s.shape}`);if(n.shape[0]!==s.shape[0])throw new Error("segmentIds and indices should have same size.");let a=e.data.get(o.dataId).values,i=e.data.get(n.dataId).values,c=e.data.get(s.dataId).values,[l,u]=Ai(a,o.shape,o.dtype,i,c,!0);return e.makeTensorInfo(u,o.dtype,l)}var TN={kernelName:Xa,backendName:"cpu",kernelFunc:P3};function L3(r){let{inputs:t,backend:e}=r,{data:o,indices:n,segmentIds:s}=t;if(o.shape.length<1)throw new Error("Data should be at least 1 dimensional but received scalar");if(n.shape.length!==1)throw new Error(`Indices should be a vector but received shape
         ${n.shape}`);if(s.shape.length!==1)throw new Error(`Segment ids should be a vector but received shape
         ${s.shape}`);if(n.shape[0]!==s.shape[0])throw new Error("segmentIds and indices should have same size.");let a=e.data.get(o.dataId).values,i=e.data.get(n.dataId).values,c=e.data.get(s.dataId).values,[l,u]=Ai(a,o.shape,o.dtype,i,c);return e.makeTensorInfo(u,o.dtype,l)}var IN={kernelName:Ya,backendName:"cpu",kernelFunc:L3};function B3(r){let{inputs:t,backend:e,attrs:o}=r,{sparseIndices:n,sparseValues:s,defaultValue:a}=t,{outputShape:i}=o,{sliceRank:c,numUpdates:l,sliceSize:u,strides:p,outputSize:m}=I.calculateShapes(s,n,i),f=!1,d=e.bufferSync(n),g;switch(s.dtype){case"bool":{let h=e.bufferSync(s),x=!!e.data.get(a.dataId).values[0];g=Sr(d,h,i,m,u,l,c,p,x,f);break}case"float32":{let h=e.bufferSync(s),x=e.data.get(a.dataId).values[0];g=Sr(d,h,i,m,u,l,c,p,x,f);break}case"int32":{let h=e.bufferSync(s),x=e.data.get(a.dataId).values[0];g=Sr(d,h,i,m,u,l,c,p,x,f);break}case"string":{let h=e.bufferSync(s),x=y.decodeString(e.data.get(a.dataId).values[0]);g=Sr(d,h,i,m,u,l,c,p,x,f);break}default:throw new Error(`Unsupported type ${s.dtype}`)}return e.makeTensorInfo(i,g.dtype,g.values)}var vN={kernelName:Za,backendName:"cpu",kernelFunc:B3};function V3(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{numOrSizeSplits:s,axis:a}=o,i=y.parseAxisParam(a,n.shape)[0],c=I.prepareSplitSize(n,s,i),l=new Array(n.shape.length).fill(0),u=n.shape.slice();return c.map(p=>{let m=[...u];m[i]=p;let f=dr({inputs:{x:n},backend:e,attrs:{begin:l,size:m}});return l[i]+=p,f})}var kN={kernelName:Ha,backendName:"cpu",kernelFunc:V3};var EN={kernelName:xl,backendName:"cpu",kernelFunc:({inputs:r,backend:t})=>{let{x:e}=r,o=t;W(e,"square");let n=o.data.get(e.dataId).values,s=new Float32Array(n.length);for(let i=0;i<n.length;++i){let c=n[i];s[i]=c*c}return{dataId:o.write(s,e.shape,e.dtype),shape:e.shape,dtype:e.dtype}}};var M3=it(Vn,(r,t)=>{let e=t;return isNaN(r)?NaN:r>0?1:e.alpha}),$N={kernelName:Vn,backendName:"cpu",kernelFunc:M3};function z3(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{begin:s,end:a,strides:i,beginMask:c,endMask:l,ellipsisMask:u,newAxisMask:p,shrinkAxisMask:m}=o;W(n,"stridedSlice");let{finalShapeSparse:f,finalShape:d,isIdentity:g,sliceDim0:h,isSimpleSlice:x,begin:b,end:N,strides:w}=ie.sliceInfo(n.shape,s,a,i,c,l,u,p,m),E;if(g)E=yt({inputs:{x:n},backend:e,attrs:{shape:d}});else if(h||x){y.assert(n.shape.length>=1,()=>`Input must have rank at least 1, got: ${n.shape.length}`);let $=ie.computeOutShape(b,N,w),R=dr({inputs:{x:n},backend:e,attrs:{begin:b,size:$}});E=yt({inputs:{x:R},backend:e,attrs:{shape:d}}),e.disposeIntermediateTensorInfo(R)}else{let $=e.bufferSync(n),R=rp(f,$,w,b);E=e.makeTensorInfo(d,R.dtype,R.values)}return E}var RN={kernelName:Qa,backendName:"cpu",kernelFunc:z3};function W3(r){let{inputs:t,backend:e,attrs:o}=r,{separator:n,nGramWidths:s,leftPad:a,rightPad:i,padWidth:c,preserveShortSequences:l}=o,{data:u,dataSplits:p}=t,m=e.data.get(u.dataId).values,f=e.data.get(p.dataId).values,[d,g]=op(m,f,n,s,a,i,c,l);return[e.makeTensorInfo([d.length],"string",d),e.makeTensorInfo(p.shape,"int32",g)]}var AN={kernelName:Ja,backendName:"cpu",kernelFunc:W3};function G3(r){let{inputs:t,backend:e,attrs:o}=r,{skipEmpty:n}=o,{input:s,delimiter:a}=t;if(s.dtype!=="string")throw new Error("Input must be of datatype string");if(s.shape.length!==1)throw new Error(`Input must be a vector, got shape: ${s.shape}`);if(a.shape.length!==0)throw new Error(`Delimiter must be a scalar, got shape: ${a.shape}`);let i=e.data.get(s.dataId).values,c=e.data.get(a.dataId).values[0],[l,u,p]=np(i,c,n),m=u.length;return[e.makeTensorInfo([m,2],"int32",l),e.makeTensorInfo([m],"string",u),e.makeTensorInfo([2],"int32",new Int32Array(p))]}var DN={kernelName:ti,backendName:"cpu",kernelFunc:G3};function U3(r){let{inputs:t,backend:e,attrs:o}=r,{numBuckets:n}=o,{input:s}=t;if(s.dtype!=="string")throw new Error("Input must be of datatype string");if(n<=0)throw new Error("Number of buckets must be at least 1");let a=e.data.get(s.dataId).values,i=sp(a,n);return e.makeTensorInfo(s.shape,"int32",i)}var _N={kernelName:ei,backendName:"cpu",kernelFunc:U3};var H3=it("Tan",r=>Math.tan(r)),FN={kernelName:"Tan",backendName:"cpu",kernelFunc:H3};var K3=it(Bn,r=>Math.tanh(r)),ON={kernelName:Bn,backendName:"cpu",kernelFunc:K3};function q3(r){let{inputs:t,backend:e}=r,{tensor:o,indices:n,updates:s}=t,{sliceRank:a,numUpdates:i,sliceSize:c,strides:l,outputSize:u}=I.calculateShapes(s,n,o.shape),p=!1,m=e.bufferSync(n),f=e.bufferSync(s),d=e.bufferSync(o),g=Sr(m,f,o.shape,u,c,i,a,l,d,p);return e.makeTensorInfo(o.shape,g.dtype,g.values)}var PN={kernelName:Ma,backendName:"cpu",kernelFunc:q3};function j3(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{reps:s}=o;W(n,"tile");let a=ap(e.bufferSync(n),s);return e.makeTensorInfo(a.shape,a.dtype,a.values)}var LN={kernelName:yo,backendName:"cpu",kernelFunc:j3};function X3(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{k:s,sorted:a}=o;W(n,"topk");let i=e.data.get(n.dataId).values,[c,l]=ip(i,n.shape,n.dtype,s,a);return[e.makeTensorInfo(c.shape,c.dtype,c.values),e.makeTensorInfo(l.shape,l.dtype,l.values)]}var BN={kernelName:ri,backendName:"cpu",kernelFunc:X3};function Y3(r){let{inputs:t,attrs:e,backend:o}=r,{image:n,transforms:s}=t,{interpolation:a,fillMode:i,fillValue:c,outputShape:l}=e,[u,p,m,f]=n.shape,[d,g]=l??[p,m],h=[u,d,g,f],x=y.computeStrides(n.shape),b=x[0],N=x[1],w=x[2],E=y.computeStrides(h),$=E[0],R=E[1],A=E[2],_=y.getTypedArrayFromDType(n.dtype,y.sizeFromShape(h));_.fill(c);let F=o.data.get(n.dataId).values,O=o.data.get(s.dataId).values;for(let B=0;B<u;++B){let M=s.shape[0]===1?O:O.subarray(B*8,B*8+8);for(let V=0;V<d;++V)for(let G=0;G<g;++G)for(let U=0;U<f;++U){let z,H=M[6]*G+M[7]*V+1;if(H===0)continue;let j=(M[0]*G+M[1]*V+M[2])/H,X=(M[3]*G+M[4]*V+M[5])/H,Q=VN(j,m,i),Y=VN(X,p,i);switch(a){case"nearest":z=eB(F,p,m,b,N,w,B,Y,Q,U,c);break;case"bilinear":z=rB(F,p,m,b,N,w,B,Y,Q,U,c);break;default:throw new Error(`Error in Transform: Expect 'nearest' or 'bilinear', but got ${a}`)}let tt=B*$+V*R+G*A+U;_[tt]=z}return o.makeTensorInfo(h,n.dtype,_)}return{dataId:o.write(_,h,n.dtype),shape:n.shape,dtype:n.dtype}}var MN={kernelName:oi,backendName:"cpu",kernelFunc:Y3};function VN(r,t,e){switch(e){case"reflect":return Z3(r,t);case"wrap":return Q3(r,t);case"nearest":return tB(r,t);default:return J3(r,t)}}function Z3(r,t){let e=r;if(e<0)if(t<=1)e=0;else{let o=2*t;e<o&&(e=o*Math.trunc(-e/o)+e),e=e<-t?e+o:-e-1}else if(e>t-1)if(t<=1)e=0;else{let o=2*t;e-=o*Math.trunc(e/o),e>=t&&(e=o-e-1)}return y.clamp(0,e,t-1)}function Q3(r,t){let e=r;if(e<0)if(t<=1)e=0;else{let o=t-1;e+=t*(Math.trunc(-e/o)+1)}else if(e>t-1)if(t<=1)e=0;else{let o=t-1;e-=t*Math.trunc(e/o)}return y.clamp(0,e,t-1)}function J3(r,t){return r}function tB(r,t){return y.clamp(0,r,t-1)}function Mc(r,t,e,o,n,s,a,i,c,l,u){let p=a*o+i*n+c*s+l;return 0<=i&&i<t&&0<=c&&c<e?r[p]:u}function eB(r,t,e,o,n,s,a,i,c,l,u){let p=Math.round(i),m=Math.round(c);return Mc(r,t,e,o,n,s,a,p,m,l,u)}function rB(r,t,e,o,n,s,a,i,c,l,u){let p=Math.floor(i),m=Math.floor(c),f=p+1,d=m+1,g=(d-c)*Mc(r,t,e,o,n,s,a,p,m,l,u)+(c-m)*Mc(r,t,e,o,n,s,a,p,d,l,u),h=(d-c)*Mc(r,t,e,o,n,s,a,f,m,l,u)+(c-m)*Mc(r,t,e,o,n,s,a,f,d,l,u);return(f-i)*g+(i-p)*h}function oB(r){let{inputs:t,attrs:e,backend:o}=r,{axis:n}=e,{x:s}=t;W(s,"unique");let a=o.data.get(s.dataId).values,{outputValues:i,outputShape:c,indices:l}=cp(a,n,s.shape,s.dtype);return[o.makeTensorInfo(c,s.dtype,i),o.makeTensorInfo([l.length],"int32",l)]}var zN={kernelName:ni,backendName:"cpu",kernelFunc:oB};function nB(r){let{inputs:t,backend:e,attrs:o}=r,{value:n}=t,{axis:s}=o;s<0&&(s+=n.shape.length);let a=n.shape.length,i=n.shape[s],c=new Array(a-1),l=0;for(let f=0;f<a;f++)f!==s&&(c[l++]=n.shape[f]);let u=new Array(a).fill(0),p=n.shape.slice();p[s]=1;let m=new Array(i);for(let f=0;f<m.length;f++){u[s]=f;let d=dr({inputs:{x:n},backend:e,attrs:{begin:u,size:p}});m[f]=yt({inputs:{x:d},backend:e,attrs:{shape:c}}),e.disposeIntermediateTensorInfo(d)}return m}var WN={kernelName:si,backendName:"cpu",kernelFunc:nB};function sB(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,segmentIds:s}=t,{numSegments:a}=o;W(n,"unsortedSegmentSum");let i=n.shape.length,c=s.shape.length,l=[],u=[],p=i-c,m=s;for(let d=0;d<p;++d){let g=_i({inputs:{input:m},backend:e,attrs:{dim:d+1}});m=g,u.push(g)}for(let d=0;d<a;++d){let g=y.createScalarValue(d,"int32"),h=e.makeTensorInfo([],"int32",g),x=zd({inputs:{a:h,b:m},backend:e}),b=mr({inputs:{x},backend:e,attrs:{dtype:"float32"}}),N=ms({inputs:{a:b,b:n},backend:e}),w=no({inputs:{x:N},backend:e,attrs:{axis:0,keepDims:!1}});l.push(w),u.push(h),u.push(x),u.push(b),u.push(N),u.push(w)}let f=Nh({inputs:l,backend:e,attrs:{axis:0}});return u.forEach(d=>e.disposeIntermediateTensorInfo(d)),f}var GN={kernelName:ai,backendName:"cpu",kernelFunc:sB};var aB=[dS,wC,hS,gS,kC,xS,yS,bS,CS,SS,wS,NS,TS,IS,vS,ES,$S,RS,AS,fS,DS,_S,FS,EC,OS,vC,$C,PS,NC,LS,VS,MS,zS,WS,GS,US,HS,KS,qS,jS,XS,YS,ZS,QS,JS,tw,ew,rw,ow,nw,sw,aw,cw,iS,lw,RC,uw,AC,pw,DC,mw,fw,dw,_C,FC,hw,gw,xw,yw,OC,PC,TC,bw,BS,Cw,Sw,ww,cS,LC,BC,Nw,VC,Tw,Iw,vw,kw,Ew,$w,Rw,MC,Aw,Dw,_w,Fw,Pw,Lw,Bw,zC,Vw,Mw,Gw,WC,GC,Uw,Hw,Kw,UC,qw,Yw,Zw,mp,Qw,lS,KC,Jw,tN,eN,rN,IC,Lc,oN,uS,pS,mS,nN,sN,aN,iN,cN,lN,uN,ZC,pN,fN,dN,hN,JC,gN,xN,yN,tS,zw,CN,SN,wN,NN,TN,IN,vN,kN,rS,EN,oS,nS,$N,RN,AN,DN,_N,sS,iw,FN,ON,PN,LN,BN,MN,HC,zN,WN,GN,jw];for(let r of aB)bl(r);var ds={},fp={alpha:!1,antialias:!1,premultipliedAlpha:!1,preserveDrawingBuffer:!1,depth:!1,stencil:!1,failIfMajorPerformanceCaveat:!0};function UN(r,t){ds[r]=t}function Ke(r,t){if(!(r in ds)||t!=null){let o=cB(r,t);if(o!==null)ds[r]=o;else return console.log("Could not get context for WebGL version",r),null}let e=ds[r];return e==null||e.isContextLost()?(delete ds[r],Ke(r)):(e.disable(e.DEPTH_TEST),e.disable(e.STENCIL_TEST),e.disable(e.BLEND),e.disable(e.DITHER),e.disable(e.POLYGON_OFFSET_FILL),e.disable(e.SAMPLE_COVERAGE),e.enable(e.SCISSOR_TEST),e.enable(e.CULL_FACE),e.cullFace(e.BACK),ds[r])}function iB(r){if(!D().getBool("IS_SAFARI")&&typeof OffscreenCanvas<"u"&&r===2)return new OffscreenCanvas(300,150);if(typeof document<"u")return document.createElement("canvas");throw new Error("Cannot create a canvas in this context")}function cB(r,t){if(r!==1&&r!==2)throw new Error("Cannot get WebGL rendering context, WebGL is disabled.");let e=t??iB(r);return e.addEventListener("webglcontextlost",o=>{o.preventDefault(),delete ds[r]},!1),D().getBool("SOFTWARE_WEBGL_ENABLED")&&(fp.failIfMajorPerformanceCaveat=!1),r===1?e.getContext("webgl",fp)||e.getContext("experimental-webgl",fp):e.getContext("webgl2",fp)}var Oo;(function(r){r[r.DENSE=0]="DENSE",r[r.SHARED_BATCH=1]="SHARED_BATCH"})(Oo||(Oo={}));var Se;(function(r){r[r.RENDER=0]="RENDER",r[r.UPLOAD=1]="UPLOAD",r[r.PIXELS=2]="PIXELS",r[r.DOWNLOAD=3]="DOWNLOAD"})(Se||(Se={}));var fe;(function(r){r[r.UNPACKED_FLOAT16=0]="UNPACKED_FLOAT16",r[r.UNPACKED_FLOAT32=1]="UNPACKED_FLOAT32",r[r.PACKED_4X1_UNSIGNED_BYTE=2]="PACKED_4X1_UNSIGNED_BYTE",r[r.PACKED_2X2_FLOAT32=3]="PACKED_2X2_FLOAT32",r[r.PACKED_2X2_FLOAT16=4]="PACKED_2X2_FLOAT16"})(fe||(fe={}));function hs(r,t){return[t,r]}function HN(r,t){return r*t}function zc(r){let t=y.sizeFromShape(r),e=Math.ceil(t/4);return y.sizeToSquarishShape(e)}function Wr(r,t){return[Math.max(1,Math.ceil(t/2)),Math.max(1,Math.ceil(r/2))]}function KN(r,t){let[e,o]=Wr(r,t);return e*o*4}function Wc(r,t){let e=r,o,n,s,a,i,c,l,u,p,m;return D().getNumber("WEBGL_VERSION")===2?(o=e.R32F,n=e.R16F,s=e.RGBA16F,a=e.RGBA32F,i=e.RED,l=4,u=1,p=e.HALF_FLOAT,m=e.FLOAT,c=e.RGBA8):(o=r.RGBA,n=r.RGBA,s=r.RGBA,a=e.RGBA,i=r.RGBA,l=4,u=4,p=t!=null?t.HALF_FLOAT_OES:null,m=r.FLOAT,c=r.RGBA),{internalFormatFloat:o,internalFormatHalfFloat:n,internalFormatPackedHalfFloat:s,internalFormatPackedFloat:a,textureFormatFloat:i,downloadTextureFormat:c,downloadUnpackNumChannels:l,defaultNumChannels:u,textureTypeHalfFloat:p,textureTypeFloat:m}}function et(r,t){let e=t();return D().getBool("DEBUG")&&lB(r),e}function lB(r){let t=r.getError();if(t!==r.NO_ERROR)throw new Error("WebGL Error: "+mB(r,t))}var uB=596e-10,pB=65504;function qN(r){return!!(D().getBool("WEBGL_RENDER_FLOAT32_ENABLED")||r===0||uB<Math.abs(r)&&Math.abs(r)<pB)}function mB(r,t){switch(t){case r.NO_ERROR:return"NO_ERROR";case r.INVALID_ENUM:return"INVALID_ENUM";case r.INVALID_VALUE:return"INVALID_VALUE";case r.INVALID_OPERATION:return"INVALID_OPERATION";case r.INVALID_FRAMEBUFFER_OPERATION:return"INVALID_FRAMEBUFFER_OPERATION";case r.OUT_OF_MEMORY:return"OUT_OF_MEMORY";case r.CONTEXT_LOST_WEBGL:return"CONTEXT_LOST_WEBGL";default:return`Unknown error code ${t}`}}function Gc(r,t){return so(r,()=>r.getExtension(t),'Extension "'+t+'" not supported on this browser.')}function jN(r,t){let e=so(r,()=>r.createShader(r.VERTEX_SHADER),"Unable to create vertex WebGLShader.");if(et(r,()=>r.shaderSource(e,t)),et(r,()=>r.compileShader(e)),r.getShaderParameter(e,r.COMPILE_STATUS)===!1)throw console.log(r.getShaderInfoLog(e)),new Error("Failed to compile vertex shader.");return e}function XN(r,t){let e=so(r,()=>r.createShader(r.FRAGMENT_SHADER),"Unable to create fragment WebGLShader.");if(et(r,()=>r.shaderSource(e,t)),et(r,()=>r.compileShader(e)),D().get("ENGINE_COMPILE_ONLY"))return e;if(r.getShaderParameter(e,r.COMPILE_STATUS)===!1)throw Eh(t,r.getShaderInfoLog(e)),new Error("Failed to compile fragment shader.");return e}var fB=/ERROR: [0-9]+:([0-9]+):/g;function Eh(r,t){let e=fB.exec(t);if(e==null){console.log(`Couldn't parse line number in error: ${t}`),console.log(r);return}let o=+e[1],n=r.split(`
`),s=n.length.toString().length+2,a=n.map((p,m)=>y.rightPad((m+1).toString(),s)+p),i=0;for(let p=0;p<a.length;p++)i=Math.max(a[p].length,i);let c=a.slice(0,o-1),l=a.slice(o-1,o),u=a.slice(o);console.log(c.join(`
`)),console.log(t.split(`
`)[0]),console.log(`%c ${y.rightPad(l[0],i)}`,"border:1px solid red; background-color:#e3d2d2; color:#a61717"),console.log(u.join(`
`))}function YN(r){return so(r,()=>r.createProgram(),"Unable to create WebGLProgram.")}function ZN(r,t){if(et(r,()=>r.linkProgram(t)),!D().get("ENGINE_COMPILE_ONLY")&&r.getProgramParameter(t,r.LINK_STATUS)===!1)throw console.log(r.getProgramInfoLog(t)),new Error("Failed to link vertex and fragment shaders.")}function hp(r,t){if(et(r,()=>r.validateProgram(t)),r.getProgramParameter(t,r.VALIDATE_STATUS)===!1)throw console.log(r.getProgramInfoLog(t)),new Error("Shader program validation failed.")}function QN(r,t){let e=so(r,()=>r.createBuffer(),"Unable to create WebGLBuffer");return et(r,()=>r.bindBuffer(r.ARRAY_BUFFER,e)),et(r,()=>r.bufferData(r.ARRAY_BUFFER,t,r.STATIC_DRAW)),e}function JN(r,t){let e=so(r,()=>r.createBuffer(),"Unable to create WebGLBuffer");return et(r,()=>r.bindBuffer(r.ELEMENT_ARRAY_BUFFER,e)),et(r,()=>r.bufferData(r.ELEMENT_ARRAY_BUFFER,t,r.STATIC_DRAW)),e}function tT(r){return so(r,()=>r.createTexture(),"Unable to create WebGLTexture.")}function eT(r,t){let e=D().getNumber("WEBGL_MAX_TEXTURE_SIZE");if(r<=0||t<=0){let o=`[${r}x${t}]`;throw new Error("Requested texture size "+o+" is invalid.")}if(r>e||t>e){let o=`[${r}x${t}]`,n=`[${e}x${e}]`;throw new Error("Requested texture size "+o+" greater than WebGL maximum on this browser / GPU "+n+".")}}function rT(r){return so(r,()=>r.createFramebuffer(),"Unable to create WebGLFramebuffer.")}function $h(r,t,e,o,n,s,a){let i=r.getAttribLocation(t,e);return i===-1?!1:(et(r,()=>r.bindBuffer(r.ARRAY_BUFFER,o)),et(r,()=>r.vertexAttribPointer(i,n,r.FLOAT,!1,s,a)),et(r,()=>r.enableVertexAttribArray(i)),!0)}function dB(r,t,e){gB(r,e),et(r,()=>r.activeTexture(r.TEXTURE0+e)),et(r,()=>r.bindTexture(r.TEXTURE_2D,t))}function oT(r,t,e){return so(r,()=>r.getUniformLocation(t,e),'uniform "'+e+'" not present in program.')}function nT(r,t,e){return r.getUniformLocation(t,e)}function sT(r,t,e,o){et(r,()=>dB(r,t,o)),et(r,()=>r.uniform1i(e,o))}function gp(r,t,e){et(r,()=>r.bindFramebuffer(r.FRAMEBUFFER,e)),et(r,()=>r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,t,0))}function Rh(r,t){et(r,()=>r.bindFramebuffer(r.FRAMEBUFFER,t)),et(r,()=>r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,null,0))}function Uc(r){let t=r.checkFramebufferStatus(r.FRAMEBUFFER);if(t!==r.FRAMEBUFFER_COMPLETE)throw new Error("Error binding framebuffer: "+hB(r,t))}function hB(r,t){switch(t){case r.FRAMEBUFFER_INCOMPLETE_ATTACHMENT:return"FRAMEBUFFER_INCOMPLETE_ATTACHMENT";case r.FRAMEBUFFER_INCOMPLETE_MISSING_ATTACHMENT:return"FRAMEBUFFER_INCOMPLETE_MISSING_ATTACHMENT";case r.FRAMEBUFFER_INCOMPLETE_DIMENSIONS:return"FRAMEBUFFER_INCOMPLETE_DIMENSIONS";case r.FRAMEBUFFER_UNSUPPORTED:return"FRAMEBUFFER_UNSUPPORTED";default:return`unknown error ${t}`}}function so(r,t,e){let o=et(r,()=>t());if(o==null)throw new Error(e);return o}function gB(r,t){let e=r.MAX_COMBINED_TEXTURE_IMAGE_UNITS-1,o=t+r.TEXTURE0;if(o<r.TEXTURE0||o>e){let n=`[gl.TEXTURE0, gl.TEXTURE${e}]`;throw new Error(`textureUnit must be in ${n}.`)}}function Po(r,t=2){return y.sizeFromShape(r.slice(0,r.length-t))}function Lo(r){if(r.length===0)throw Error("Cannot get rows and columns of an empty shape array.");return[r.length>1?r[r.length-2]:1,r[r.length-1]]}function Hc(r){let t=[1,1,1];return r.length===0||r.length===1&&r[0]===1||(t=[Po(r),...Lo(r)]),t}function aT(r,t=!1){let e=D().getNumber("WEBGL_MAX_TEXTURE_SIZE"),o=D().getNumber("WEBGL_MAX_SIZE_FOR_NARROW_TEXTURE");o===1/0&&D().getBool("WEBGL_AUTO_SQUARIFY_NARROW_TEXTURE_SHAPE")&&(o=e/2),t&&(e=e*2,o=o*2,r=r.map((i,c)=>c>=r.length-2?y.nearestLargerEven(r[c]):r[c]),r.length===1&&(r=[2,r[0]])),r.length!==2&&(r=y.squeezeShape(r).newShape);let n=y.sizeFromShape(r),s=null;r.length<=1&&n<=e?s=[1,n]:r.length===2&&r[0]<=e&&r[1]<=e?s=r:r.length===3&&r[0]*r[1]<=e&&r[2]<=e?s=[r[0]*r[1],r[2]]:r.length===3&&r[0]<=e&&r[1]*r[2]<=e?s=[r[0],r[1]*r[2]]:r.length===4&&r[0]*r[1]*r[2]<=e&&r[3]<=e?s=[r[0]*r[1]*r[2],r[3]]:r.length===4&&r[0]<=e&&r[1]*r[2]*r[3]<=e&&(s=[r[0],r[1]*r[2]*r[3]]);let a=s!=null&&Math.max(...s)>o&&Math.min(...s)<=(t?2:1)&&Math.min(...s)>0;if(s==null||a)if(t){let i=Po(r),c=2,l=2;r.length&&([c,l]=Lo(r)),n=i*(c/2)*(l/2),s=y.sizeToSquarishShape(n).map(u=>u*2)}else s=y.sizeToSquarishShape(n);return s}function dp(r){return r%2===0}function gs(r,t){if(r=r.slice(-2),t=t.slice(-2),y.arraysEqual(r,t)||!r.length||!t.length||r[0]===0||r[1]===0||t[0]===0||t[1]===0)return!0;if(r.length!==t.length){let e=r[r.length-1],o=t[t.length-1];if(e===o||dp(e)&&dp(o)&&(r[0]===1||t[0]===1))return!0}return r[1]===t[1]&&dp(r[0])&&dp(t[0])}var Ih,vh;function iT(r){if(Ih==null){let t=Ke(r);Ih=t.getParameter(t.MAX_TEXTURE_SIZE)}return Ih}function cT(r){if(vh==null){let t=Ke(r);vh=t.getParameter(t.MAX_TEXTURE_IMAGE_UNITS)}return Math.min(16,vh)}function lT(r){if(r===0)return 0;let t,e=Ke(r);return rr(e,"EXT_disjoint_timer_query_webgl2")&&r===2?t=2:rr(e,"EXT_disjoint_timer_query")?t=1:t=0,t}function rr(r,t){return r.getExtension(t)!=null}function Ah(r){try{if(Ke(r)!=null)return!0}catch(t){return console.log("Error when getting WebGL context: ",t),!1}return!1}function uT(r){if(r===0)return!1;let t=Ke(r);if(r===1){if(!rr(t,"OES_texture_float"))return!1}else if(!rr(t,"EXT_color_buffer_float"))return!1;return kh(t)}function pT(r){if(r===0)return!1;let t=Ke(r);if(r===1){if(!rr(t,"OES_texture_float")||!rr(t,"WEBGL_color_buffer_float"))return!1}else{if(rr(t,"EXT_color_buffer_float"))return kh(t);let o="EXT_color_buffer_half_float";if(rr(t,o)){let n=t.getExtension(o);return xB(t,n)}return!1}return kh(t)}function kh(r){let t=Wc(r),e=r.createTexture();r.bindTexture(r.TEXTURE_2D,e),r.texImage2D(r.TEXTURE_2D,0,t.internalFormatFloat,1,1,0,t.textureFormatFloat,t.textureTypeFloat,null);let s=r.createFramebuffer();r.bindFramebuffer(r.FRAMEBUFFER,s),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,e,0);let a=r.checkFramebufferStatus(r.FRAMEBUFFER)===r.FRAMEBUFFER_COMPLETE;return r.bindTexture(r.TEXTURE_2D,null),r.bindFramebuffer(r.FRAMEBUFFER,null),r.deleteTexture(e),r.deleteFramebuffer(s),a}function xB(r,t){let e=Wc(r,t),o=r.createTexture();r.bindTexture(r.TEXTURE_2D,o),r.texImage2D(r.TEXTURE_2D,0,e.internalFormatHalfFloat,1,1,0,e.textureFormatFloat,e.textureTypeHalfFloat,null);let a=r.createFramebuffer();r.bindFramebuffer(r.FRAMEBUFFER,a),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,o,0);let i=r.checkFramebufferStatus(r.FRAMEBUFFER)===r.FRAMEBUFFER_COMPLETE;return r.bindTexture(r.TEXTURE_2D,null),r.bindFramebuffer(r.FRAMEBUFFER,null),r.deleteTexture(o),r.deleteFramebuffer(a),i}function mT(r){return r!==2?!1:Ke(r).fenceSync!=null}function Gr(r,t){Array.isArray(r)||(r=[r]),r.forEach(e=>{e!=null&&y.assert(e.dtype!=="complex64",()=>`${t} does not support complex64 tensors in the WebGL backend.`)})}var at=D();at.registerFlag("HAS_WEBGL",()=>at.getNumber("WEBGL_VERSION")>0);at.registerFlag("WEBGL_VERSION",()=>Ah(2)?2:Ah(1)?1:0);at.registerFlag("WEBGL_CHECK_NUMERICAL_PROBLEMS",()=>!1);at.registerFlag("WEBGL_BUFFER_SUPPORTED",()=>at.get("WEBGL_VERSION")===2);at.registerFlag("WEBGL_CPU_FORWARD",()=>!0);at.registerFlag("WEBGL_FORCE_F16_TEXTURES",()=>!1);at.registerFlag("WEBGL_PACK",()=>at.getBool("HAS_WEBGL"));at.registerFlag("WEBGL_PACK_NORMALIZATION",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_PACK_CLIP",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_PACK_DEPTHWISECONV",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_PACK_BINARY_OPERATIONS",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_PACK_UNARY_OPERATIONS",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_PACK_ARRAY_OPERATIONS",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_PACK_IMAGE_OPERATIONS",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_PACK_REDUCE",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_LAZILY_UNPACK",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_CONV_IM2COL",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_PACK_CONV2DTRANSPOSE",()=>at.getBool("WEBGL_PACK"));at.registerFlag("WEBGL_MAX_TEXTURE_SIZE",()=>iT(at.getNumber("WEBGL_VERSION")));at.registerFlag("WEBGL_MAX_TEXTURES_IN_SHADER",()=>cT(at.getNumber("WEBGL_VERSION")));at.registerFlag("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION",()=>{let r=at.getNumber("WEBGL_VERSION");return r===0?0:lT(r)});at.registerFlag("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE",()=>at.getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION")>0&&!wo.isMobile());at.registerFlag("WEBGL_RENDER_FLOAT32_CAPABLE",()=>uT(at.getNumber("WEBGL_VERSION")));at.registerFlag("WEBGL_RENDER_FLOAT32_ENABLED",()=>at.getBool("WEBGL_FORCE_F16_TEXTURES")?!1:at.getBool("WEBGL_RENDER_FLOAT32_CAPABLE"));at.registerFlag("WEBGL_DOWNLOAD_FLOAT_ENABLED",()=>pT(at.getNumber("WEBGL_VERSION")));at.registerFlag("WEBGL_FENCE_API_ENABLED",()=>mT(at.getNumber("WEBGL_VERSION")));at.registerFlag("WEBGL_SIZE_UPLOAD_UNIFORM",()=>at.getBool("WEBGL_RENDER_FLOAT32_ENABLED")?4:0);at.registerFlag("WEBGL_DELETE_TEXTURE_THRESHOLD",()=>-1,r=>{if(typeof r!="number")throw new Error(`WEBGL_DELETE_TEXTURE_THRESHOLD must be a number but got ${r}.`);if(r<0&&r!==-1)throw new Error(`WEBGL_DELETE_TEXTURE_THRESHOLD must be -1 (indicating never delete) or at least 0, but got ${r}.`)});at.registerFlag("WEBGL_FLUSH_THRESHOLD",()=>wo.isMobile()?1:-1,r=>{if(typeof r!="number")throw new Error(`WEBGL_FLUSH_THRESHOLD must be a number but got ${r}.`);if(r<0&&r!==-1)throw new Error(`WEBGL_FLUSH_THRESHOLD must be -1 (indicating never manual flush) or at least 0, but got ${r}.`)});at.registerFlag("CPU_HANDOFF_SIZE_THRESHOLD",()=>128);at.registerFlag("WEBGL_USE_SHAPES_UNIFORMS",()=>!1);at.registerFlag("TOPK_LAST_DIM_CPU_HANDOFF_SIZE_THRESHOLD",()=>1e5);at.registerFlag("TOPK_K_CPU_HANDOFF_THRESHOLD",()=>128);at.registerFlag("WEBGL_EXP_CONV",()=>!1);at.registerFlag("SOFTWARE_WEBGL_ENABLED",()=>at.getBool("IS_TEST"));at.registerFlag("WEBGL_MAX_SIZE_FOR_NARROW_TEXTURE",()=>1/0);at.registerFlag("WEBGL_AUTO_SQUARIFY_NARROW_TEXTURE_SHAPE",()=>!1);at.registerFlag("WEBGL2_ISNAN_CUSTOM",()=>!1);at.registerFlag("ENGINE_COMPILE_ONLY",()=>!1);function Wt(){let r,t,e,o,n,s,a,i,c,l;return D().getNumber("WEBGL_VERSION")===2?(r="#version 300 es",t="in",e="out",o="in",n="texture",s="outputColor",a="out vec4 outputColor;",i=D().getBool("WEBGL2_ISNAN_CUSTOM")?`
      bool isnan_custom(float val) {
        uint floatToUint = floatBitsToUint(val);
        return (floatToUint & 0x7fffffffu) > 0x7f800000u;
      }

      bvec4 isnan_custom(vec4 val) {
        return bvec4(isnan_custom(val.x),
          isnan_custom(val.y), isnan_custom(val.z), isnan_custom(val.w));
      }

      #define isnan(value) isnan_custom(value)
    `:"",c="",l=`
      #define round(value) newRound(value)
      int newRound(float value) {
        return int(floor(value + 0.5));
      }

      ivec4 newRound(vec4 value) {
        return ivec4(floor(value + vec4(0.5)));
      }
    `):(r="",t="attribute",e="varying",o="varying",n="texture2D",s="gl_FragColor",a="",i=`
      #define isnan(value) isnan_custom(value)
      bool isnan_custom(float val) {
        return (val > 0. || val < 1. || val == 0.) ? false : true;
      }
      bvec4 isnan_custom(vec4 val) {
        return bvec4(isnan(val.x), isnan(val.y), isnan(val.z), isnan(val.w));
      }
    `,c=`
      uniform float INFINITY;

      bool isinf(float val) {
        return abs(val) == INFINITY;
      }
      bvec4 isinf(vec4 val) {
        return equal(abs(val), vec4(INFINITY));
      }
    `,l=`
      int round(float value) {
        return int(floor(value + 0.5));
      }

      ivec4 round(vec4 value) {
        return ivec4(floor(value + vec4(0.5)));
      }
    `),{version:r,attribute:t,varyingVs:e,varyingFs:o,texture2D:n,output:s,defineOutput:a,defineSpecialNaN:i,defineSpecialInf:c,defineRound:l}}function wr(r,t,e="index"){let o=y.computeStrides(t);return o.map((n,s)=>{let a=`int ${r[s]} = ${e} / ${n}`,i=s===o.length-1?`int ${r[s+1]} = ${e} - ${r[s]} * ${n}`:`index -= ${r[s]} * ${n}`;return`${a}; ${i};`}).join("")}function xs(r,t,e="index"){let o=y.computeStrides(t);return o.map((n,s)=>{let a=`int ${r[s]} = ${e} / outShapeStrides[${s}]`,i=s===o.length-1?`int ${r[s+1]} = ${e} - ${r[s]} * outShapeStrides[${s}]`:`index -= ${r[s]} * outShapeStrides[${s}]`;return`${a}; ${i};`}).join("")}function yB(r,t){let e=r.length,o=r.map(s=>`${t}[${s}]`),n=new Array(e-1);n[e-2]=o[e-1];for(let s=e-3;s>=0;--s)n[s]=`(${n[s+1]} * ${o[s+1]})`;return n}function fT(r,t,e="index"){let o=r.map((s,a)=>a),n=yB(o,t);return n.map((s,a)=>{let i=`int ${r[a]} = ${e} / ${n[a]}`,c=a===n.length-1?`int ${r[a+1]} = ${e} - ${r[a]} * ${n[a]}`:`index -= ${r[a]} * ${n[a]}`;return`${i}; ${c};`}).join("")}function Fi(r){let t=y.computeStrides(r).map(e=>e.toString());return`
  int getFlatIndex(ivec3 coords) {
    return coords.x * ${t[0]} + coords.y * ${t[1]} + coords.z;
  }
`}function Oi(){return`
  int getFlatIndex(ivec3 coords) {
    return coords.x * outShapeStrides[0] + coords.y * outShapeStrides[1] + coords.z;
  }
`}var yp=`
  const float FLOAT_MAX = 1.70141184e38;
  const float FLOAT_MIN = 1.17549435e-38;

  lowp vec4 encode_float(highp float v) {
    if (isnan(v)) {
      return vec4(255, 255, 255, 255);
    }

    highp float av = abs(v);

    if(av < FLOAT_MIN) {
      return vec4(0.0, 0.0, 0.0, 0.0);
    } else if(v > FLOAT_MAX) {
      return vec4(0.0, 0.0, 128.0, 127.0) / 255.0;
    } else if(v < -FLOAT_MAX) {
      return vec4(0.0, 0.0,  128.0, 255.0) / 255.0;
    }

    highp vec4 c = vec4(0,0,0,0);

    highp float e = floor(log2(av));
    highp float m = exp2(fract(log2(av))) - 1.0;

    c[2] = floor(128.0 * m);
    m -= c[2] / 128.0;
    c[1] = floor(32768.0 * m);
    m -= c[1] / 32768.0;
    c[0] = floor(8388608.0 * m);

    highp float ebias = e + 127.0;
    c[3] = floor(ebias / 2.0);
    ebias -= c[3] * 2.0;
    c[2] += floor(ebias) * 128.0;

    c[3] += 128.0 * step(0.0, -v);

    return c / 255.0;
  }
`;var{getBroadcastDims:dT}=I;function hT(r,t,e){let o=[];if(r.forEach(f=>{let d=y.sizeFromShape(f.shapeInfo.logicalShape);if(f.shapeInfo.isUniform?o.push(`uniform float ${f.name}${d>1?`[${d}]`:""};`):(o.push(`uniform sampler2D ${f.name};`),o.push(`uniform int offset${f.name};`)),e.enableShapeUniforms){let{uniformShape:g}=bp(e.packedInputs,f.shapeInfo.logicalShape,f.shapeInfo.texShape);switch(g.length){case 1:o.push(`uniform int ${f.name}Shape;`);break;case 2:o.push(`uniform ivec2 ${f.name}Shape;`);break;case 3:o.push(`uniform ivec3 ${f.name}Shape;`);break;case 4:o.push(`uniform ivec4 ${f.name}Shape;`);break;default:break}o.push(`uniform ivec2 ${f.name}TexShape;`)}}),e.enableShapeUniforms){switch(t.logicalShape.length){case 1:o.push("uniform int outShape;");break;case 2:o.push("uniform ivec2 outShape;"),o.push("uniform int outShapeStrides;");break;case 3:o.push("uniform ivec3 outShape;"),o.push("uniform ivec2 outShapeStrides;");break;case 4:o.push("uniform ivec4 outShape;"),o.push("uniform ivec3 outShapeStrides;");break;default:break}o.push("uniform ivec2 outTexShape;")}e.customUniforms&&e.customUniforms.forEach(f=>{o.push(`uniform ${f.type} ${f.name}${f.arrayIndex?`[${f.arrayIndex}]`:""};`)});let n=o.join(`
`),s=r.map(f=>bB(f,t,e.packedInputs,e.enableShapeUniforms)).join(`
`),a=t.texShape,i=Wt(),c=wB(i),l,u,p=IB(i);return t.isPacked?(l=CB(t.logicalShape,a,e.enableShapeUniforms),u=TB(i)):(l=SB(t.logicalShape,a,e.enableShapeUniforms),u=NB(i)),e.packedInputs&&(p+=$B),[p,c,u,n,l,s,e.userCode].join(`
`)}function Li(r,t=!1){let e=r.shapeInfo.logicalShape;switch(e.length){case 0:return zB(r,t);case 1:return GB(r,t);case 2:return HB(r,t);case 3:return qB(r,t);case 4:return XB(r,t);case 5:return YB(r);case 6:return ZB(r);default:throw new Error(`${e.length}-D input sampling is not yet supported`)}}function gT(r,t){switch(r.shapeInfo.logicalShape.length){case 0:return MB(r);case 1:return WB(r,t);case 2:return UB(r,t);case 3:return KB(r,t);default:return jB(r,t)}}function bB(r,t,e=!1,o){let n="";e?n+=gT(r,o):n+=Li(r,o);let s=r.shapeInfo.logicalShape,a=t.logicalShape;return s.length<=a.length&&(e?n+=QB(r,t):n+=JB(r,t)),n}function CB(r,t,e){switch(r.length){case 0:return xT();case 1:return RB(r,t,e);case 2:return BB(r,t,e);case 3:return DB(r,t,e);default:return FB(r,t,e)}}function SB(r,t,e){switch(r.length){case 0:return xT();case 1:return AB(r,t,e);case 2:return VB(r,t,e);case 3:return _B(r,t,e);case 4:return OB(r,t,e);case 5:return PB(r,t);case 6:return LB(r,t);default:throw new Error(`${r.length}-D output sampling is not yet supported`)}}function wB(r){return`
    float sampleTexture(sampler2D textureSampler, vec2 uv) {
      return ${r.texture2D}(textureSampler, uv).r;
    }
  `}function NB(r){return`
    void setOutput(float val) {
      ${r.output} = vec4(val, 0, 0, 0);
    }
  `}function TB(r){return`
    void setOutput(vec4 val) {
      ${r.output} = val;
    }
  `}function IB(r){return`${r.version}
    precision highp float;
    precision highp int;
    precision highp sampler2D;
    ${r.varyingFs} vec2 resultUV;
    ${r.defineOutput}
    const vec2 halfCR = vec2(0.5, 0.5);

    struct ivec5
    {
      int x;
      int y;
      int z;
      int w;
      int u;
    };

    struct ivec6
    {
      int x;
      int y;
      int z;
      int w;
      int u;
      int v;
    };

    uniform float NAN;
    ${r.defineSpecialNaN}
    ${r.defineSpecialInf}
    ${r.defineRound}

    int imod(int x, int y) {
      return x - y * (x / y);
    }

    int idiv(int a, int b, float sign) {
      int res = a / b;
      int mod = imod(a, b);
      if (sign < 0. && mod != 0) {
        res -= 1;
      }
      return res;
    }

    //Based on the work of Dave Hoskins
    //www.shadertoy.com/view/4djSRW
    #define HASHSCALE1 443.8975
    float random(float seed){
      vec2 p = resultUV * seed;
      vec3 p3  = fract(vec3(p.xyx) * HASHSCALE1);
      p3 += dot(p3, p3.yzx + 19.19);
      return fract((p3.x + p3.y) * p3.z);
    }

    ${vB}
    ${kB}
    ${EB}
  `}var vB=`
vec2 uvFromFlat(int texNumR, int texNumC, int index) {
  int texR = index / texNumC;
  int texC = index - texR * texNumC;
  return (vec2(texC, texR) + halfCR) / vec2(texNumC, texNumR);
}
vec2 packedUVfrom1D(int texNumR, int texNumC, int index) {
  int texelIndex = index / 2;
  int texR = texelIndex / texNumC;
  int texC = texelIndex - texR * texNumC;
  return (vec2(texC, texR) + halfCR) / vec2(texNumC, texNumR);
}
`,kB=`
vec2 packedUVfrom2D(int texelsInLogicalRow, int texNumR,
  int texNumC, int row, int col) {
  int texelIndex = (row / 2) * texelsInLogicalRow + (col / 2);
  int texR = texelIndex / texNumC;
  int texC = texelIndex - texR * texNumC;
  return (vec2(texC, texR) + halfCR) / vec2(texNumC, texNumR);
}
`,EB=`
vec2 packedUVfrom3D(int texNumR, int texNumC,
    int texelsInBatch, int texelsInLogicalRow, int b,
    int row, int col) {
  int index = b * texelsInBatch + (row / 2) * texelsInLogicalRow + (col / 2);
  int texR = index / texNumC;
  int texC = index - texR * texNumC;
  return (vec2(texC, texR) + halfCR) / vec2(texNumC, texNumR);
}
`,$B=`
  float getChannel(vec4 frag, vec2 innerDims) {
    vec2 modCoord = mod(innerDims, 2.);
    return modCoord.x == 0. ?
      (modCoord.y == 0. ? frag.r : frag.g) :
      (modCoord.y == 0. ? frag.b : frag.a);
  }
  float getChannel(vec4 frag, int dim) {
    float modCoord = mod(float(dim), 2.);
    return modCoord == 0. ? frag.r : frag.g;
  }
`;function xT(){return`
    int getOutputCoords() {
      return 0;
    }
  `}function RB(r,t,e){let o=[Math.ceil(t[0]/2),Math.ceil(t[1]/2)];return o[0]===1?e?`
      int getOutputCoords() {
        return 2 * int(resultUV.x * ceil(float(outTexShape[1]) / 2.0));
      }
    `:`
      int getOutputCoords() {
        return 2 * int(resultUV.x * ${o[1]}.0);
      }
    `:o[1]===1?e?`
      int getOutputCoords() {
        return 2 * int(resultUV.y * ceil(float(outTexShape[0]) / 2.0));
      }
    `:`
      int getOutputCoords() {
        return 2 * int(resultUV.y * ${o[0]}.0);
      }
    `:e?`
    int getOutputCoords() {
      ivec2 packedTexShape = ivec2(ceil(float(outTexShape[0]) / 2.0), ceil(float(outTexShape[1]) / 2.0));
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(packedTexShape[0], packedTexShape[1]));
      return 2 * (resTexRC.x * packedTexShape[1] + resTexRC.y);
    }
  `:`
    int getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${o[0]}, ${o[1]}));
      return 2 * (resTexRC.x * ${o[1]} + resTexRC.y);
    }
  `}function AB(r,t,e){return t[0]===1?e?`
      int getOutputCoords() {
        return int(resultUV.x * float(outTexShape[1]));
      }
    `:`
      int getOutputCoords() {
        return int(resultUV.x * ${t[1]}.0);
      }
    `:t[1]===1?e?`
      int getOutputCoords() {
        return int(resultUV.y * float(outTexShape[0]));
      }
    `:`
      int getOutputCoords() {
        return int(resultUV.y * ${t[0]}.0);
      }
    `:e?`
    int getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(outTexShape[0], outTexShape[1]));
      return resTexRC.x * outTexShape[1] + resTexRC.y;
    }
  `:`
    int getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${t[0]}, ${t[1]}));
      return resTexRC.x * ${t[1]} + resTexRC.y;
    }
  `}function DB(r,t,e){if(e)return`
    ivec3 getOutputCoords() {
      ivec2 packedTexShape = ivec2(ceil(float(outTexShape[0]) / 2.0), ceil(float(outTexShape[1]) / 2.0));
      int texelsInLogicalRow = int(ceil(float(outShape[2]) / 2.0));
      int texelsInBatch = texelsInLogicalRow * int(ceil(float(outShape[1]) / 2.0));
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(packedTexShape[0], packedTexShape[1]));
      int index = resTexRC.x * packedTexShape[1] + resTexRC.y;

      int b = index / texelsInBatch;
      index -= b * texelsInBatch;

      int r = 2 * (index / texelsInLogicalRow);
      int c = imod(index, texelsInLogicalRow) * 2;

      return ivec3(b, r, c);
    }
  `;let o=[Math.ceil(t[0]/2),Math.ceil(t[1]/2)],n=Math.ceil(r[2]/2),s=n*Math.ceil(r[1]/2);return`
    ivec3 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${o[0]}, ${o[1]}));
      int index = resTexRC.x * ${o[1]} + resTexRC.y;

      int b = index / ${s};
      index -= b * ${s};

      int r = 2 * (index / ${n});
      int c = imod(index, ${n}) * 2;

      return ivec3(b, r, c);
    }
  `}function _B(r,t,e){if(e)return`
  ivec3 getOutputCoords() {
    ivec2 resTexRC = ivec2(resultUV.yx *
                           vec2(outTexShape[0], outTexShape[1]));
    int index = resTexRC.x * outTexShape[1] + resTexRC.y;
    ${xs(["r","c","d"],r)}
    return ivec3(r, c, d);
  }
`;let o=wr(["r","c","d"],r);return`
    ivec3 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${t[0]}, ${t[1]}));
      int index = resTexRC.x * ${t[1]} + resTexRC.y;
      ${o}
      return ivec3(r, c, d);
    }
  `}function FB(r,t,e){if(e)return`
    ivec4 getOutputCoords() {
      ivec2 packedTexShape = ivec2(ceil(float(outTexShape[0]) / 2.0), ceil(float(outTexShape[1]) / 2.0));
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(packedTexShape[0], packedTexShape[1]));
      int index = resTexRC.x * packedTexShape[1] + resTexRC.y;

      int texelsInLogicalRow = int(ceil(float(outShape[3]) / 2.0));
      int texelsInBatch = texelsInLogicalRow * int(ceil(float(outShape[2]) / 2.0));
      int texelsInBatchN = texelsInBatch * outShape[1];

      int b2 = index / texelsInBatchN;
      index -= b2 * texelsInBatchN;

      int b = index / texelsInBatch;
      index -= b * texelsInBatch;

      int r = 2 * (index / texelsInLogicalRow);
      int c = imod(index, texelsInLogicalRow) * 2;

      return ivec4(b2, b, r, c);
    }
  `;let o=[Math.ceil(t[0]/2),Math.ceil(t[1]/2)],n=Math.ceil(r[r.length-1]/2),s=n*Math.ceil(r[r.length-2]/2),a=s,i="",c="b, r, c";for(let l=2;l<r.length-1;l++)a*=r[r.length-l-1],i=`
      int b${l} = index / ${a};
      index -= b${l} * ${a};
    `+i,c=`b${l}, `+c;return`
    ivec${r.length} getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${o[0]}, ${o[1]}));
      int index = resTexRC.x * ${o[1]} + resTexRC.y;

      ${i}

      int b = index / ${s};
      index -= b * ${s};

      int r = 2 * (index / ${n});
      int c = imod(index, ${n}) * 2;

      return ivec${r.length}(${c});
    }
  `}function OB(r,t,e){if(e)return`
    ivec4 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
        vec2(outTexShape[0], outTexShape[1]));
      int index = resTexRC.x * outTexShape[1] + resTexRC.y;
      ${xs(["r","c","d","d2"],r)}
      return ivec4(r, c, d, d2);
    }
  `;let o=wr(["r","c","d","d2"],r);return`
    ivec4 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
        vec2(${t[0]}, ${t[1]}));
      int index = resTexRC.x * ${t[1]} + resTexRC.y;
      ${o}
      return ivec4(r, c, d, d2);
    }
  `}function PB(r,t){let e=wr(["r","c","d","d2","d3"],r);return`
    ivec5 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx * vec2(${t[0]},
                             ${t[1]}));

      int index = resTexRC.x * ${t[1]} + resTexRC.y;

      ${e}

      ivec5 outShape = ivec5(r, c, d, d2, d3);
      return outShape;
    }
  `}function LB(r,t){let e=wr(["r","c","d","d2","d3","d4"],r);return`
    ivec6 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
        vec2(${t[0]}, ${t[1]}));
      int index = resTexRC.x * ${t[1]} + resTexRC.y;

      ${e}

      ivec6 result = ivec6(r, c, d, d2, d3, d4);
      return result;
    }
  `}function BB(r,t,e){let o=[Math.ceil(t[0]/2),Math.ceil(t[1]/2)];if(y.arraysEqual(r,t))return e?`
      ivec2 getOutputCoords() {
        ivec2 packedTexShape = ivec2(ceil(float(outTexShape[0]) / 2.0), ceil(float(outTexShape[1]) / 2.0));
        return 2 * ivec2(resultUV.yx * vec2(packedTexShape[0], packedTexShape[1]));
      }
    `:`
      ivec2 getOutputCoords() {
        return 2 * ivec2(resultUV.yx * vec2(${o[0]}, ${o[1]}));
      }
    `;let n=Math.ceil(r[1]/2);return e?`
    ivec2 getOutputCoords() {
      ivec2 packedTexShape = ivec2(ceil(float(outTexShape[0]) / 2.0), ceil(float(outTexShape[1]) / 2.0));
      int texelsInLogicalRow = int(ceil(float(outShape[1]) / 2.0));
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(packedTexShape[0], packedTexShape[1]));

      int index = resTexRC.x * packedTexShape[1] + resTexRC.y;
      int r = 2 * (index / texelsInLogicalRow);
      int c = imod(index, texelsInLogicalRow) * 2;

      return ivec2(r, c);
    }
  `:`
    ivec2 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${o[0]}, ${o[1]}));

      int index = resTexRC.x * ${o[1]} + resTexRC.y;
      int r = 2 * (index / ${n});
      int c = imod(index, ${n}) * 2;

      return ivec2(r, c);
    }
  `}function VB(r,t,e){return y.arraysEqual(r,t)?e?`
      ivec2 getOutputCoords() {
        return ivec2(resultUV.yx * vec2(outTexShape[0], outTexShape[1]));
      }
    `:`
      ivec2 getOutputCoords() {
        return ivec2(resultUV.yx * vec2(${t[0]}, ${t[1]}));
      }
    `:r[1]===1?e?`
      ivec2 getOutputCoords() {
        ivec2 resTexRC = ivec2(resultUV.yx *
                               vec2(outTexShape[0], outTexShape[1]));
        int index = resTexRC.x * outTexShape[1] + resTexRC.y;
        return ivec2(index, 0);
      }
    `:`
      ivec2 getOutputCoords() {
        ivec2 resTexRC = ivec2(resultUV.yx *
                               vec2(${t[0]}, ${t[1]}));
        int index = resTexRC.x * ${t[1]} + resTexRC.y;
        return ivec2(index, 0);
      }
    `:r[0]===1?e?`
      ivec2 getOutputCoords() {
        ivec2 resTexRC = ivec2(resultUV.yx *
                               vec2(outTexShape[0], outTexShape[1]));
        int index = resTexRC.x * outTexShape[1] + resTexRC.y;
        return ivec2(0, index);
      }
    `:`
      ivec2 getOutputCoords() {
        ivec2 resTexRC = ivec2(resultUV.yx *
                               vec2(${t[0]}, ${t[1]}));
        int index = resTexRC.x * ${t[1]} + resTexRC.y;
        return ivec2(0, index);
      }
    `:e?`
    ivec2 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(outTexShape[0], outTexShape[1]));
      int index = resTexRC.x * outTexShape[1] + resTexRC.y;
      int r = index / outShape[1];
      int c = index - r * outShape[1];
      return ivec2(r, c);
    }
  `:`
    ivec2 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${t[0]}, ${t[1]}));
      int index = resTexRC.x * ${t[1]} + resTexRC.y;
      int r = index / ${r[1]};
      int c = index - r * ${r[1]};
      return ivec2(r, c);
    }
  `}function ys(r){return`offset${r}`}function MB(r){let t=r.name,e="get"+t.charAt(0).toUpperCase()+t.slice(1),o=Wt();return`
    vec4 ${e}() {
      return ${o.texture2D}(${t}, halfCR);
    }
  `}function zB(r,t){let e=r.name,o="get"+e.charAt(0).toUpperCase()+e.slice(1);if(r.shapeInfo.isUniform)return`float ${o}() {return ${e};}`;let[n,s]=r.shapeInfo.texShape;if(n===1&&s===1)return`
      float ${o}() {
        return sampleTexture(${e}, halfCR);
      }
    `;let a=ys(e);if(t)return`
    float ${o}() {
      vec2 uv = uvFromFlat(${e}TexShape[0], ${e}TexShape[1], ${a});
      return sampleTexture(${e}, uv);
    }
  `;let[i,c]=r.shapeInfo.texShape;return`
    float ${o}() {
      vec2 uv = uvFromFlat(${i}, ${c}, ${a});
      return sampleTexture(${e}, uv);
    }
  `}function WB(r,t){let e=r.name,o="get"+e.charAt(0).toUpperCase()+e.slice(1),n=r.shapeInfo.texShape,s=Wt();if(t)return`
    vec4 ${o}(int index) {
      ivec2 packedTexShape = ivec2(ceil(float(${e}TexShape[0]) / 2.0), ceil(float(${e}TexShape[1]) / 2.0));
      vec2 uv = packedUVfrom1D(
        packedTexShape[0], packedTexShape[1], index);
      return ${s.texture2D}(${e}, uv);
    }
  `;let a=[Math.ceil(n[0]/2),Math.ceil(n[1]/2)];return`
    vec4 ${o}(int index) {
      vec2 uv = packedUVfrom1D(
        ${a[0]}, ${a[1]}, index);
      return ${s.texture2D}(${e}, uv);
    }
  `}function GB(r,t){let e=r.name,o="get"+e.charAt(0).toUpperCase()+e.slice(1);if(r.shapeInfo.isUniform)return`
      float ${o}(int index) {
        ${Bi(r)}
      }
    `;let n=r.shapeInfo.texShape,s=n[0],a=n[1];if(a===1&&s===1)return`
      float ${o}(int index) {
        return sampleTexture(${e}, halfCR);
      }
    `;let i=ys(e);return a===1?t?`
      float ${o}(int index) {
        vec2 uv = vec2(0.5, (float(index + ${i}) + 0.5) / float(${e}TexShape[0]));
        return sampleTexture(${e}, uv);
      }
    `:`
      float ${o}(int index) {
        vec2 uv = vec2(0.5, (float(index + ${i}) + 0.5) / ${s}.0);
        return sampleTexture(${e}, uv);
      }
    `:s===1?t?`
      float ${o}(int index) {
        vec2 uv = vec2((float(index + ${i}) + 0.5) / float(${e}TexShape[1]), 0.5);
        return sampleTexture(${e}, uv);
      }
    `:`
      float ${o}(int index) {
        vec2 uv = vec2((float(index + ${i}) + 0.5) / ${a}.0, 0.5);
        return sampleTexture(${e}, uv);
      }
    `:t?`
    float ${o}(int index) {
      vec2 uv = uvFromFlat(${e}TexShape[0], ${e}TexShape[1], index + ${i});
      return sampleTexture(${e}, uv);
    }
  `:`
    float ${o}(int index) {
      vec2 uv = uvFromFlat(${s}, ${a}, index + ${i});
      return sampleTexture(${e}, uv);
    }
  `}function UB(r,t){let e=r.shapeInfo.logicalShape,o=r.name,n="get"+o.charAt(0).toUpperCase()+o.slice(1),s=r.shapeInfo.texShape,a=s[0],i=s[1],c=Wt();if(s!=null&&y.arraysEqual(e,s))return t?`
      vec4 ${n}(int row, int col) {
        vec2 uv = (vec2(col, row) + halfCR) / vec2(${o}TexShape[1], ${o}TexShape[0]);

        return ${c.texture2D}(${o}, uv);
      }
    `:`
      vec4 ${n}(int row, int col) {
        vec2 uv = (vec2(col, row) + halfCR) / vec2(${i}.0, ${a}.0);

        return ${c.texture2D}(${o}, uv);
      }
    `;if(t)return`
    vec4 ${n}(int row, int col) {
      ivec2 packedTexShape = ivec2(ceil(float(${o}TexShape[0]) / 2.0), ceil(float(${o}TexShape[1]) / 2.0));
      int valuesPerRow = int(ceil(float(${o}Shape[1]) / 2.0));
      vec2 uv = packedUVfrom2D(valuesPerRow, packedTexShape[0], packedTexShape[1], row, col);
      return ${c.texture2D}(${o}, uv);
    }
  `;let l=[Math.ceil(s[0]/2),Math.ceil(s[1]/2)],u=Math.ceil(e[1]/2);return`
    vec4 ${n}(int row, int col) {
      vec2 uv = packedUVfrom2D(${u}, ${l[0]}, ${l[1]}, row, col);
      return ${c.texture2D}(${o}, uv);
    }
  `}function HB(r,t){let e=r.shapeInfo.logicalShape,o=r.name,n="get"+o.charAt(0).toUpperCase()+o.slice(1),s=r.shapeInfo.texShape;if(s!=null&&y.arraysEqual(e,s)){if(t)return`
      float ${n}(int row, int col) {
        vec2 uv = (vec2(col, row) + halfCR) / vec2(${o}TexShape[1], ${o}TexShape[0]);
        return sampleTexture(${o}, uv);
      }
    `;let m=s[0],f=s[1];return`
    float ${n}(int row, int col) {
      vec2 uv = (vec2(col, row) + halfCR) / vec2(${f}.0, ${m}.0);
      return sampleTexture(${o}, uv);
    }
  `}let{newShape:a,keptDims:i}=y.squeezeShape(e),c=a;if(c.length<e.length){let m=Vi(r,c),f=["row","col"];return`
      ${Li(m,t)}
      float ${n}(int row, int col) {
        return ${n}(${Mi(f,i)});
      }
    `}if(r.shapeInfo.isUniform)return`
      float ${n}(int row, int col) {
        int index = round(dot(vec2(row, col), vec2(${e[1]}, 1)));
        ${Bi(r)}
      }
    `;let l=s[0],u=s[1],p=ys(o);return u===1?t?`
      float ${n}(int row, int col) {
        float index = dot(vec3(row, col, ${p}), vec3(${o}Shape[1], 1, 1));
        vec2 uv = vec2(0.5, (index + 0.5) / float(${o}TexShape[0]));
        return sampleTexture(${o}, uv);
      }
    `:`
    float ${n}(int row, int col) {
      float index = dot(vec3(row, col, ${p}), vec3(${e[1]}, 1, 1));
      vec2 uv = vec2(0.5, (index + 0.5) / ${l}.0);
      return sampleTexture(${o}, uv);
    }
  `:l===1?t?`
      float ${n}(int row, int col) {
        float index = dot(vec3(row, col, ${p}), vec3(${o}Shape[1], 1, 1));
        vec2 uv = vec2((index + 0.5) / float(${o}TexShape[1]), 0.5);
        return sampleTexture(${o}, uv);
      }
    `:`
    float ${n}(int row, int col) {
      float index = dot(vec3(row, col, ${p}), vec3(${e[1]}, 1, 1));
      vec2 uv = vec2((index + 0.5) / ${u}.0, 0.5);
      return sampleTexture(${o}, uv);
    }
  `:t?`
      float ${n}(int row, int col) {
        // Explicitly use integer operations as dot() only works on floats.
        int index = row * ${o}Shape[1] + col + ${p};
        vec2 uv = uvFromFlat(${o}TexShape[0], ${o}TexShape[1], index);
        return sampleTexture(${o}, uv);
      }
    `:`
  float ${n}(int row, int col) {
    // Explicitly use integer operations as dot() only works on floats.
    int index = row * ${e[1]} + col + ${p};
    vec2 uv = uvFromFlat(${l}, ${u}, index);
    return sampleTexture(${o}, uv);
  }
`}function KB(r,t){let e=r.shapeInfo.logicalShape,o=r.name,n="get"+o.charAt(0).toUpperCase()+o.slice(1),s=r.shapeInfo.texShape,a=[Math.ceil(s[0]/2),Math.ceil(s[1]/2)];if(e[0]===1){let m=e.slice(1),f=[1,2],d=Vi(r,m),g=["b","row","col"];return`
        ${gT(d,t)}
        vec4 ${n}(int b, int row, int col) {
          return ${n}(${Mi(g,f)});
        }
      `}let i=Wt();if(t)return`
    vec4 ${n}(int b, int row, int col) {
      ivec2 packedTexShape = ivec2(ceil(float(${o}TexShape[0]) / 2.0), ceil(float(${o}TexShape[1]) / 2.0));
      int valuesPerRow = int(ceil(float(${o}Shape[2]) / 2.0));
      int texelsInBatch = valuesPerRow * int(ceil(float(${o}Shape[1]) / 2.0));
      vec2 uv = packedUVfrom3D(
        packedTexShape[0], packedTexShape[1], texelsInBatch, valuesPerRow, b, row, col);
      return ${i.texture2D}(${o}, uv);
    }
  `;let c=a[0],l=a[1],u=Math.ceil(e[2]/2),p=u*Math.ceil(e[1]/2);return`
    vec4 ${n}(int b, int row, int col) {
      vec2 uv = packedUVfrom3D(
        ${c}, ${l}, ${p}, ${u}, b, row, col);
      return ${i.texture2D}(${o}, uv);
    }
  `}function qB(r,t){let e=r.shapeInfo.logicalShape,o=r.name,n="get"+o.charAt(0).toUpperCase()+o.slice(1),s=e[1]*e[2],a=e[2],{newShape:i,keptDims:c}=y.squeezeShape(e),l=i;if(l.length<e.length){let g=Vi(r,l),h=["row","col","depth"];return`
        ${Li(g,t)}
        float ${n}(int row, int col, int depth) {
          return ${n}(${Mi(h,c)});
        }
      `}if(r.shapeInfo.isUniform)return`
      float ${n}(int row, int col, int depth) {
        int index = round(dot(vec3(row, col, depth),
                          vec3(${s}, ${a}, 1)));
        ${Bi(r)}
      }
    `;let u=r.shapeInfo.texShape,p=u[0],m=u[1],f=r.shapeInfo.flatOffset;if(m===s&&f==null)return t?`
      float ${n}(int row, int col, int depth) {
        int stride1 = ${o}Shape[2];
        float texR = float(row);
        float texC = dot(vec2(col, depth), vec2(stride1, 1));
        vec2 uv = (vec2(texC, texR) + halfCR) /
                   vec2(${o}TexShape[1], ${o}TexShape[0]);
        return sampleTexture(${o}, uv);
      }
    `:`
        float ${n}(int row, int col, int depth) {
          float texR = float(row);
          float texC = dot(vec2(col, depth), vec2(${a}, 1));
          vec2 uv = (vec2(texC, texR) + halfCR) /
                     vec2(${m}.0, ${p}.0);
          return sampleTexture(${o}, uv);
        }
      `;if(m===a&&f==null)return t?`
      float ${n}(int row, int col, int depth) {
        float texR = dot(vec2(row, col), vec2(${o}Shape[1], 1));
        float texC = float(depth);
        vec2 uv = (vec2(texC, texR) + halfCR) / vec2(${o}TexShape[1], ${o}TexShape[0]);
        return sampleTexture(${o}, uv);
      }
    `:`
    float ${n}(int row, int col, int depth) {
      float texR = dot(vec2(row, col), vec2(${e[1]}, 1));
      float texC = float(depth);
      vec2 uv = (vec2(texC, texR) + halfCR) / vec2(${m}.0, ${p}.0);
      return sampleTexture(${o}, uv);
    }
  `;let d=ys(o);return t?`
    float ${n}(int row, int col, int depth) {
      // Explicitly use integer operations as dot() only works on floats.
      int stride0 = ${o}Shape[1] * ${o}Shape[2];
      int stride1 = ${o}Shape[2];
      int index = row * stride0 + col * stride1 + depth + ${d};
      vec2 uv = uvFromFlat(${o}TexShape[0], ${o}TexShape[1], index);
      return sampleTexture(${o}, uv);
    }
    `:`
      float ${n}(int row, int col, int depth) {
        // Explicitly use integer operations as dot() only works on floats.
        int index = row * ${s} + col * ${a} + depth + ${d};
        vec2 uv = uvFromFlat(${p}, ${m}, index);
        return sampleTexture(${o}, uv);
      }
  `}function jB(r,t){let e=r.name,o="get"+e.charAt(0).toUpperCase()+e.slice(1),n=Wt();if(t)return`
    vec4 ${o}(int b2, int b, int row, int col) {
      int valuesPerRow = int(ceil(float(${e}Shape[3]) / 2.0));
      int texelsInBatch = valuesPerRow * int(ceil(float(${e}Shape[2]) / 2.0));
      int index = b * texelsInBatch + (row / 2) * valuesPerRow + (col / 2);
      texelsInBatch *= ${e}Shape[1];
      index = b2 * texelsInBatch + index;
      ivec2 packedTexShape = ivec2(ceil(float(${e}TexShape[0]) / 2.0), ceil(float(${e}TexShape[1]) / 2.0));
      int texR = index / packedTexShape[1];
      int texC = index - texR * packedTexShape[1];
      vec2 uv = (vec2(texC, texR) + halfCR) / vec2(packedTexShape[1], packedTexShape[0]); return ${n.texture2D}(${e}, uv);
    }
  `;let s=r.shapeInfo.logicalShape,a=s.length,i=r.shapeInfo.texShape,c=[Math.ceil(i[0]/2),Math.ceil(i[1]/2)],l=c[0],u=c[1],p=Math.ceil(s[a-1]/2),m=p*Math.ceil(s[a-2]/2),f="int b, int row, int col",d=`b * ${m} + (row / 2) * ${p} + (col / 2)`;for(let g=2;g<a-1;g++)f=`int b${g}, `+f,m*=s[a-g-1],d=`b${g} * ${m} + `+d;return`
    vec4 ${o}(${f}) {
      int index = ${d};
      int texR = index / ${u};
      int texC = index - texR * ${u};
      vec2 uv = (vec2(texC, texR) + halfCR) / vec2(${u}, ${l});
      return ${n.texture2D}(${e}, uv);
    }
  `}function XB(r,t){let e=r.shapeInfo.logicalShape,o=r.name,n="get"+o.charAt(0).toUpperCase()+o.slice(1),s=e[3],a=e[2]*s,i=e[1]*a,{newShape:c,keptDims:l}=y.squeezeShape(e);if(c.length<e.length){let b=Vi(r,c),N=["row","col","depth","depth2"];return`
      ${Li(b,t)}
      float ${n}(int row, int col, int depth, int depth2) {
        return ${n}(${Mi(N,l)});
      }
    `}if(r.shapeInfo.isUniform)return`
      float ${n}(int row, int col, int depth, int depth2) {
        int index = round(dot(vec4(row, col, depth, depth2),
                          vec4(${i}, ${a}, ${s}, 1)));
        ${Bi(r)}
      }
    `;let u=r.shapeInfo.flatOffset,p=r.shapeInfo.texShape,m=p[0],f=p[1],d=`int stride2 = ${o}Shape[3];`,g=`int stride1 = ${o}Shape[2] * stride2;`,h=`int stride0 = ${o}Shape[1] * stride1;`;if(f===i&&u==null)return t?`
      float ${n}(int row, int col, int depth, int depth2) {
        ${d}
        ${g}
        float texR = float(row);
        float texC =
            dot(vec3(col, depth, depth2),
                vec3(stride1, stride2, 1));
        vec2 uv = (vec2(texC, texR) + halfCR) /
                   vec2(${o}TexShape[1], ${o}TexShape[0]);
        return sampleTexture(${o}, uv);
      }
    `:`
      float ${n}(int row, int col, int depth, int depth2) {
        float texR = float(row);
        float texC =
            dot(vec3(col, depth, depth2),
                vec3(${a}, ${s}, 1));
        vec2 uv = (vec2(texC, texR) + halfCR) /
                   vec2(${f}.0, ${m}.0);
        return sampleTexture(${o}, uv);
      }
    `;if(f===s&&u==null)return t?`
      float ${n}(int row, int col, int depth, int depth2) {
        float texR = dot(vec3(row, col, depth),
                         vec3(${o}Shape[1] * ${o}Shape[2], ${o}Shape[2], 1));
        float texC = float(depth2);
        vec2 uv = (vec2(texC, texR) + halfCR) /
                  vec2(${o}TexShape[1], ${o}TexShape[0]);
        return sampleTexture(${o}, uv);
      }
    `:`
      float ${n}(int row, int col, int depth, int depth2) {
        float texR = dot(vec3(row, col, depth),
                         vec3(${e[1]*e[2]}, ${e[2]}, 1));
        float texC = float(depth2);
        vec2 uv = (vec2(texC, texR) + halfCR) /
                  vec2(${f}.0, ${m}.0);
        return sampleTexture(${o}, uv);
      }
    `;let x=ys(o);return t?`
    float ${n}(int row, int col, int depth, int depth2) {
      // Explicitly use integer operations as dot() only works on floats.
      ${d}
      ${g}
      ${h}
      int index = row * stride0 + col * stride1 +
          depth * stride2 + depth2;
      vec2 uv = uvFromFlat(${o}TexShape[0], ${o}TexShape[1], index + ${x});
      return sampleTexture(${o}, uv);
    }
  `:`
    float ${n}(int row, int col, int depth, int depth2) {
      // Explicitly use integer operations as dot() only works on floats.
      int index = row * ${i} + col * ${a} +
          depth * ${s} + depth2;
      vec2 uv = uvFromFlat(${m}, ${f}, index + ${x});
      return sampleTexture(${o}, uv);
    }
  `}function YB(r){let t=r.shapeInfo.logicalShape,e=r.name,o="get"+e.charAt(0).toUpperCase()+e.slice(1),n=t[4],s=t[3]*n,a=t[2]*s,i=t[1]*a,{newShape:c,keptDims:l}=y.squeezeShape(t);if(c.length<t.length){let g=Vi(r,c),h=["row","col","depth","depth2","depth3"];return`
      ${Li(g)}
      float ${o}(int row, int col, int depth, int depth2, int depth3) {
        return ${o}(${Mi(h,l)});
      }
    `}if(r.shapeInfo.isUniform)return`
      float ${o}(int row, int col, int depth, int depth2, int depth3) {
        float index = dot(
          vec4(row, col, depth, depth2),
          vec4(${i}, ${a}, ${s}, ${n})) +
          depth3;
        ${Bi(r)}
      }
    `;let u=r.shapeInfo.flatOffset,p=r.shapeInfo.texShape,m=p[0],f=p[1];if(f===i&&u==null)return`
      float ${o}(int row, int col, int depth, int depth2, int depth3) {
        int texR = row;
        float texC = dot(vec4(col, depth, depth2, depth3),
                         vec4(${a}, ${s}, ${n}, 1));
        vec2 uv = (vec2(texC, texR) + halfCR) /
                   vec2(${f}.0, ${m}.0);
        return sampleTexture(${e}, uv);
      }
    `;if(f===n&&u==null)return`
      float ${o}(int row, int col, int depth, int depth2, int depth3) {
        float texR = dot(
          vec4(row, col, depth, depth2),
          vec4(${t[1]*t[2]*t[3]},
               ${t[2]*t[3]}, ${t[3]}, 1));
        int texC = depth3;
        vec2 uv = (vec2(texC, texR) + halfCR) /
                  vec2(${f}.0, ${m}.0);
        return sampleTexture(${e}, uv);
      }
    `;let d=ys(e);return`
    float ${o}(int row, int col, int depth, int depth2, int depth3) {
      // Explicitly use integer operations as dot() only works on floats.
      int index = row * ${i} + col * ${a} + depth * ${s} +
          depth2 * ${n} + depth3 + ${d};
      vec2 uv = uvFromFlat(${m}, ${f}, index);
      return sampleTexture(${e}, uv);
    }
  `}function ZB(r){let t=r.shapeInfo.logicalShape,e=r.name,o="get"+e.charAt(0).toUpperCase()+e.slice(1),{newShape:n,keptDims:s}=y.squeezeShape(t);if(n.length<t.length){let h=Vi(r,n),x=["row","col","depth","depth2","depth3","depth4"];return`
      ${Li(h)}
      float ${o}(int row, int col, int depth,
                    int depth2, int depth3, int depth4) {
        return ${o}(${Mi(x,s)});
      }
    `}let a=t[5],i=t[4]*a,c=t[3]*i,l=t[2]*c,u=t[1]*l;if(r.shapeInfo.isUniform)return`
      float ${o}(int row, int col, int depth,
                  int depth2, int depth3, int depth4) {
        int index = round(dot(
          vec4(row, col, depth, depth2),
          vec4(${u}, ${l}, ${c}, ${i})) +
          dot(
            vec2(depth3, depth4),
            vec2(${a}, 1)));
        ${Bi(r)}
      }
    `;let p=r.shapeInfo.flatOffset,m=r.shapeInfo.texShape,f=m[0],d=m[1];if(d===u&&p==null)return`
      float ${o}(int row, int col, int depth,
                    int depth2, int depth3, int depth4) {
        int texR = row;
        float texC = dot(vec4(col, depth, depth2, depth3),
          vec4(${l}, ${c}, ${i}, ${a})) +
               float(depth4);
        vec2 uv = (vec2(texC, texR) + halfCR) /
                   vec2(${d}.0, ${f}.0);
        return sampleTexture(${e}, uv);
      }
    `;if(d===a&&p==null)return`
      float ${o}(int row, int col, int depth,
                    int depth2, int depth3, int depth4) {
        float texR = dot(vec4(row, col, depth, depth2),
          vec4(${t[1]*t[2]*t[3]*t[4]},
               ${t[2]*t[3]*t[4]},
               ${t[3]*t[4]},
               ${t[4]})) + float(depth3);
        int texC = depth4;
        vec2 uv = (vec2(texC, texR) + halfCR) /
                  vec2(${d}.0, ${f}.0);
        return sampleTexture(${e}, uv);
      }
    `;let g=ys(e);return`
    float ${o}(int row, int col, int depth,
                  int depth2, int depth3, int depth4) {
      // Explicitly use integer operations as dot() only works on floats.
      int index = row * ${u} + col * ${l} + depth * ${c} +
          depth2 * ${i} + depth3 * ${a} + depth4 + ${g};
      vec2 uv = uvFromFlat(${f}, ${d}, index);
      return sampleTexture(${e}, uv);
    }
  `}function Bi(r){let t=r.name,e=y.sizeFromShape(r.shapeInfo.logicalShape);return e<2?`return ${t};`:`
    for (int i = 0; i < ${e}; i++) {
      if (i == index) {
        return ${t}[i];
      }
    }
  `}function QB(r,t){let e=r.name,o=e.charAt(0).toUpperCase()+e.slice(1),n="get"+o+"AtOutCoords",s=r.shapeInfo.logicalShape.length,a=t.logicalShape.length,i=dT(r.shapeInfo.logicalShape,t.logicalShape),c=mt(a),l=a-s,u,p=["x","y","z","w","u","v"];s===0?u="":a<2&&i.length>=1?u="coords = 0;":u=i.map(b=>`coords.${p[b+l]} = 0;`).join(`
`);let m="";a<2&&s>0?m="coords":m=r.shapeInfo.logicalShape.map((b,N)=>`coords.${p[N+l]}`).join(", ");let f="return outputValue;",g=y.sizeFromShape(r.shapeInfo.logicalShape)===1,x=y.sizeFromShape(t.logicalShape)===1;if(s===1&&!g&&!x)f=`
      return vec4(outputValue.xy, outputValue.xy);
    `;else if(g&&!x)a===1?f=`
        return vec4(outputValue.x, outputValue.x, 0., 0.);
      `:f=`
        return vec4(outputValue.x);
      `;else if(i.length){let b=s-2,N=s-1;i.indexOf(b)>-1&&i.indexOf(N)>-1?f="return vec4(outputValue.x);":i.indexOf(b)>-1?f="return vec4(outputValue.x, outputValue.y, outputValue.x, outputValue.y);":i.indexOf(N)>-1&&(f="return vec4(outputValue.xx, outputValue.zz);")}return`
    vec4 ${n}() {
      ${c} coords = getOutputCoords();
      ${u}
      vec4 outputValue = get${o}(${m});
      ${f}
    }
  `}function JB(r,t){let e=r.name,o=e.charAt(0).toUpperCase()+e.slice(1),n="get"+o+"AtOutCoords",s=t.texShape,a=r.shapeInfo.texShape,i=r.shapeInfo.logicalShape.length,c=t.logicalShape.length;if(!r.shapeInfo.isUniform&&i===c&&r.shapeInfo.flatOffset==null&&y.arraysEqual(a,s))return`
      float ${n}() {
        return sampleTexture(${e}, resultUV);
      }
    `;let l=mt(c),u=dT(r.shapeInfo.logicalShape,t.logicalShape),p=c-i,m,f=["x","y","z","w","u","v"];i===0?m="":c<2&&u.length>=1?m="coords = 0;":m=u.map(g=>`coords.${f[g+p]} = 0;`).join(`
`);let d="";return c<2&&i>0?d="coords":d=r.shapeInfo.logicalShape.map((g,h)=>`coords.${f[h+p]}`).join(", "),`
    float ${n}() {
      ${l} coords = getOutputCoords();
      ${m}
      return get${o}(${d});
    }
  `}function mt(r){if(r<=1)return"int";if(r===2)return"ivec2";if(r===3)return"ivec3";if(r===4)return"ivec4";if(r===5)return"ivec5";if(r===6)return"ivec6";throw Error(`GPU for rank ${r} is not yet supported`)}function bp(r,t,e){let{newShape:o,keptDims:n}=y.squeezeShape(t),s=t.length,a=r&&s===3&&t[0]===1,i=a?t.slice(1):o,c=!r&&s>1&&!y.arraysEqual(t,e)&&o.length<s||a;return{useSqueezeShape:c,uniformShape:c?i:t,keptDims:n}}function Vi(r,t){let e=JSON.parse(JSON.stringify(r));return e.shapeInfo.logicalShape=t,e}function Mi(r,t){return t.map(e=>r[e]).join(", ")}function bT(r,t,e,o){let n=e.map((u,p)=>{let m={logicalShape:u.shape,texShape:u.isUniform?null:u.texData.texShape,isUniform:u.isUniform,isPacked:u.isUniform?!1:u.texData.isPacked,flatOffset:null};return u.texData!=null&&u.texData.slice!=null&&u.texData.slice.flatOffset>0&&(m.flatOffset=u.texData.slice.flatOffset),{name:t.variableNames[p],shapeInfo:m}}),s=n.map(u=>u.shapeInfo),a={logicalShape:o.shape,texShape:o.texData.texShape,isUniform:!1,isPacked:o.texData.isPacked,flatOffset:null},i=hT(n,a,t),c=XN(r.gl,i),l=r.createProgram(c);return D().get("ENGINE_COMPILE_ONLY")?{program:t,fragmentShader:c,source:i,webGLProgram:l,inShapeInfos:s,outShapeInfo:a,variablesLocations:null,customUniformLocations:null,infLoc:null,nanLoc:null,outShapeLocation:null,outShapeStridesLocation:null,outTexShapeLocation:null}:(r.buildVao(l),Object.assign({program:t,fragmentShader:c,source:i,webGLProgram:l,inShapeInfos:s,outShapeInfo:a},Dh(r,t,l)))}function Dh(r,t,e){let o=[],n=[],s,a,i,c=null,l=null;l=r.getUniformLocation(e,"NAN",!1),D().getNumber("WEBGL_VERSION")===1&&(c=r.getUniformLocation(e,"INFINITY",!1));let u=!1;for(let p of t.variableNames){let m={name:p,uniform:r.getUniformLocation(e,p,u),offset:r.getUniformLocation(e,`offset${p}`,u)};t.enableShapeUniforms&&(m.shape=r.getUniformLocation(e,`${p}Shape`,u),m.texShape=r.getUniformLocation(e,`${p}TexShape`,u)),o.push(m)}if(t.enableShapeUniforms&&(s=r.getUniformLocation(e,"outShape",u),i=r.getUniformLocation(e,"outShapeStrides",u),a=r.getUniformLocation(e,"outTexShape",u)),t.customUniforms)for(let p of t.customUniforms)n.push(r.getUniformLocation(e,p.name,u));return{variablesLocations:o,customUniformLocations:n,infLoc:c,nanLoc:l,outShapeLocation:s,outShapeStridesLocation:i,outTexShapeLocation:a}}function yT(r,t){if(r.length!==t.length)throw Error(`Binary was compiled with ${r.length} inputs, but was executed with ${t.length} inputs`);r.forEach((e,o)=>{let n=e.logicalShape,s=t[o],a=s.shape;if(!y.arraysEqual(n,a))throw Error(`Binary was compiled with different shapes than the current args. Shapes ${n} and ${a} must match`);if(e.isUniform&&s.isUniform)return;let i=e.texShape,c=s.isUniform?null:s.texData.texShape;if(!y.arraysEqual(i,c))throw Error(`Binary was compiled with different texture shapes than the current args. Shape ${i} and ${c} must match`)})}function CT(r,t,e,o,n){t.program.enableShapeUniforms||(yT(t.inShapeInfos,e),yT([t.outShapeInfo],[o]));let s=o.texData.texture,a=o.texData.texShape;o.texData.isPacked?r.setOutputPackedMatrixTexture(s.texture,a[0],a[1]):r.setOutputMatrixTexture(s.texture,a[0],a[1]),r.setProgram(t.webGLProgram),r.bindVertexArray(t.webGLProgram.vao),D().getNumber("WEBGL_VERSION")===1&&t.infLoc!==null&&r.gl.uniform1f(t.infLoc,1/0),t.nanLoc!==null&&r.gl.uniform1f(t.nanLoc,NaN);for(let c=0;c<e.length;++c){let l=e[c],{uniform:u,offset:p,shape:m,texShape:f}=t.variablesLocations[c];if(m){let{uniformShape:d}=bp(t.program.packedInputs,l.shape,l.texData.texShape);switch(d.length){case 1:r.gl.uniform1iv(m,new Int32Array(d));break;case 2:r.gl.uniform2iv(m,new Int32Array(d));break;case 3:r.gl.uniform3iv(m,new Int32Array(d));break;case 4:r.gl.uniform4iv(m,new Int32Array(d));break;default:break}}if(f&&r.gl.uniform2i(f,l.texData.texShape[0],l.texData.texShape[1]),u!=null){if(l.isUniform){if(y.sizeFromShape(l.shape)<2)r.gl.uniform1f(u,l.uniformValues[0]);else{let d=l.uniformValues;d instanceof Float32Array||(d=new Float32Array(d)),r.gl.uniform1fv(u,d)}continue}l.texData.slice!=null&&p!=null&&r.gl.uniform1i(p,l.texData.slice.flatOffset),r.setInputMatrixTexture(l.texData.texture.texture,u,c)}}let i=t.outShapeLocation;if(i)switch(o.shape.length){case 1:r.gl.uniform1iv(i,new Int32Array(o.shape));break;case 2:r.gl.uniform2iv(i,new Int32Array(o.shape));break;case 3:r.gl.uniform3iv(i,new Int32Array(o.shape));break;case 4:r.gl.uniform4iv(i,new Int32Array(o.shape));break;default:break}if(t.outShapeStridesLocation){let c=y.computeStrides(o.shape);switch(o.shape.length){case 2:r.gl.uniform1iv(t.outShapeStridesLocation,new Int32Array(c));break;case 3:r.gl.uniform2iv(t.outShapeStridesLocation,new Int32Array(c));break;case 4:r.gl.uniform3iv(t.outShapeStridesLocation,new Int32Array(c));break;default:break}}if(t.outTexShapeLocation&&r.gl.uniform2i(t.outTexShapeLocation,o.texData.texShape[0],o.texData.texShape[1]),t.program.customUniforms&&n)for(let c=0;c<t.program.customUniforms.length;++c){let l=t.program.customUniforms[c],u=t.customUniformLocations[c],p=n[c];if(l.type==="float")r.gl.uniform1fv(u,p);else if(l.type==="vec2")r.gl.uniform2fv(u,p);else if(l.type==="vec3")r.gl.uniform3fv(u,p);else if(l.type==="vec4")r.gl.uniform4fv(u,p);else if(l.type==="int")r.gl.uniform1iv(u,p);else if(l.type==="ivec2")r.gl.uniform2iv(u,p);else if(l.type==="ivec3")r.gl.uniform3iv(u,p);else if(l.type==="ivec4")r.gl.uniform4iv(u,p);else throw Error(`uniform type ${l.type} is not supported yet.`)}r.executeProgram()}function ST(r,t,e){let o="";t.concat(e).forEach(a=>{let i=a.texData!=null&&a.texData.slice!=null&&a.texData.slice.flatOffset>0;if(r.enableShapeUniforms&&!a.isUniform){let c=a.texData.texShape,{useSqueezeShape:l,uniformShape:u,keptDims:p}=bp(r.packedInputs,a.shape,c),m="",f="",d="";if(u.length===1&&r.packedInputs){let E=[Math.ceil(c[0]/2),Math.ceil(c[1]/2)];m=`${E[0]>1}_${E[1]>1}`}else if(u.length===2&&!r.packedInputs)f=`${u[0]>1}_${u[1]>1}`;else if(u.length>2&&!r.packedInputs){let E=y.computeStrides(u);d=`${E[0]===c[1]}_${E[E.length-1]===c[1]}`}let g=a.shape.length,h=u.length===2&&y.arraysEqual(a.shape,c),x=y.sizeFromShape(a.shape)===1,b=I.getBroadcastDims(a.shape,e.shape),N=!r.packedInputs&&g===e.shape.length&&y.arraysEqual(c,e.texData.texShape),w=r.packedInputs||u.length>2?"":`${c[0]>1}_${c[1]>1}`;o+=`${g}_${N}_${l?p:""}_${u.length}_${x}_${b}_${h}_${m}_${f}_${d}_${w}_${i}`}else{let c=a.isUniform?"uniform":a.texData.texShape;o+=`${a.shape}_${c}_${i}`}});let n=r.userCode,s=r.constructor.name;return s+="_"+o+"_"+n+`${D().getNumber("WEBGL_VERSION")}`,s}function At(r){return D().getBool("WEBGL_USE_SHAPES_UNIFORMS")&&r<=4}var Cp=class{constructor(t){this.variableNames=["A"],this.packedInputs=!1,this.packedOutput=!0,this.outPackingScheme=Oo.DENSE,this.customUniforms=[{name:"texShape",type:"ivec2"}];let e=Wt();this.outputShape=t,this.enableShapeUniforms=At(this.outputShape.length),this.userCode=`
      ivec3 outCoordsFromFlatIndex(int index) {
        ${this.enableShapeUniforms?xs(["r","c","d"],t):wr(["r","c","d"],t)}
        return ivec3(r, c, d);
      }

      void main() {
        ivec2 resTexRC = ivec2(resultUV.yx * vec2(texShape[0], texShape[1]));
        int index = 4 * (resTexRC.x * texShape[1] + resTexRC.y);

        vec4 result = vec4(0.);

        for (int i=0; i<4; i++) {
          int flatIndex = index + i;
          ivec3 rc = outCoordsFromFlatIndex(flatIndex);
          result[i] = getA(rc.x, rc.y, rc.z);
        }

        ${e.output} = result;
      }
    `}};var Sp=class{constructor(t){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.outPackingScheme=Oo.DENSE,this.customUniforms=[{name:"texShape",type:"ivec2"}];let e=Wt();this.outputShape=t,this.enableShapeUniforms=At(this.outputShape.length),this.userCode=`
      ivec3 outCoordsFromFlatIndex(int index) {
        ${this.enableShapeUniforms?xs(["r","c","d"],t):wr(["r","c","d"],t)}
        return ivec3(r, c, d);
      }

      void main() {
        ivec2 resTexRC = ivec2(resultUV.yx * vec2(texShape[0], texShape[1]));
        int index = 4 * (resTexRC.x * texShape[1] + resTexRC.y);

        vec4 result = vec4(0.);

        for (int i=0; i<4; i++) {
          int flatIndex = index + i;
          ivec3 rc = outCoordsFromFlatIndex(flatIndex);
          result[i] = getChannel(getA(rc.x, rc.y, rc.z), vec2(rc.y, rc.z));
        }

        ${e.output} = result;
      }
    `}};var wp=class{constructor(t){this.variableNames=["A"],this.outTexUsage=Se.DOWNLOAD;let e=Wt();this.outputShape=t,this.userCode=`
      ${yp}

      void main() {
        float x = getAAtOutCoords();
        ${e.output} = encode_float(x);
      }
    `}};var Np=class{constructor(t){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!1,this.outTexUsage=Se.DOWNLOAD;let e=Wt();this.outputShape=t,this.userCode=`
      ${yp}

      void main() {
        ivec3 coords = getOutputCoords();
        float x = getChannel(getAAtOutCoords(), vec2(coords.y, coords.z));
        ${e.output} = encode_float(x);
      }
    `}};var rV={R:0,G:1,B:2,A:3},Kc=class{constructor(t,e=!1,o="RGBA"){this.variableNames=["A"],this.customUniforms=[{name:"texShape",type:"ivec2"}];let n=Wt();this.outputShape=t,this.enableShapeUniforms=At(this.outputShape.length);let s="result";e&&(s="floor(result * 255. + 0.5)");let a="";for(let i=0;i<o.length;i++){let c=o[i];a+=`
          if(offset == ${i}) {
            result = values[${rV[c]}];
          }`}this.userCode=`
      ${this.enableShapeUniforms?Oi():Fi(t)}

      void main() {
        ivec3 coords = getOutputCoords();
        int flatIndex = getFlatIndex(coords);
        float result = 0.;
        int offset = imod(flatIndex, ${o.length});

        flatIndex = idiv(flatIndex, ${o.length}, 1.);

        int r = flatIndex / texShape[1];
        if (r < texShape[0]) {
          int c = imod(flatIndex, texShape[1]);
          vec2 uv = (vec2(c, r) + halfCR) / vec2(texShape[1], texShape[0]);
          vec4 values = ${n.texture2D}(A, uv);
          ${a}
        }
        ${n.output} = vec4(${s}, 0., 0., 0.);
      }
    `}};var Tp=class{constructor(t,e=!1){this.variableNames=["A"],this.packedInputs=!1,this.packedOutput=!0,this.customUniforms=[{name:"texShape",type:"ivec2"}];let o=Wt();this.outputShape=t,this.enableShapeUniforms=At(this.outputShape.length);let n="",s="result";e&&(s="floor(result * 255. + 0.5)");for(let a=0;a<=1;a++)for(let i=0;i<=1;i++){let c=a*2+i;n+=`
          localCoords = coords;
          if(localCoords[2] + ${i} < ${this.enableShapeUniforms?"outShape[2]":`${t[2]}`}) {
          localCoords[2] += ${i};
          if (localCoords[1] + ${a} < ${this.enableShapeUniforms?"outShape[1]":`${t[1]}`}) {
            localCoords[1] += ${a};

            flatIndex = getFlatIndex(localCoords);
            offset = imod(flatIndex, 4);

            flatIndex = idiv(flatIndex, 4, 1.);

            int r = flatIndex / texShape[1];
            int c = imod(flatIndex, texShape[1]);
            vec2 uv = (vec2(c, r) + halfCR) / vec2(texShape[1], texShape[0]);
            values = ${o.texture2D}(A, uv);

            if (offset == 0) {
              result[${c}] = values[0];
            } else if (offset == 1) {
              result[${c}] = values[1];
            } else if (offset == 2) {
              result[${c}] = values[2];
            } else {
              result[${c}] = values[3];
            }
          }
        }
        `}this.userCode=`
        ${this.enableShapeUniforms?Oi():Fi(t)}

        void main() {
          ivec3 coords = getOutputCoords();

          vec4 result = vec4(0.);
          int flatIndex, r, c, offset;
          ivec3 localCoords;
          vec2 uv;
          vec4 values;

          ${n}

          ${o.output} = ${s};
        }
    `}};function wT(r){let t=Wt(),e=`${t.version}
    precision highp float;
    ${t.attribute} vec3 clipSpacePos;
    ${t.attribute} vec2 uv;
    ${t.varyingVs} vec2 resultUV;

    void main() {
      gl_Position = vec4(clipSpacePos, 1);
      resultUV = uv;
    }`;return jN(r,e)}function NT(r){let t=new Float32Array([-1,1,0,0,1,-1,-1,0,0,0,1,1,0,1,1,1,-1,0,1,0]);return QN(r,t)}function TT(r){let t=new Uint16Array([0,1,2,2,1,3]);return JN(r,t)}function qc(r,t,e,o,n,s){eT(t,e);let a=tT(r),i=r.TEXTURE_2D;return et(r,()=>r.bindTexture(i,a)),et(r,()=>r.texParameteri(i,r.TEXTURE_WRAP_S,r.CLAMP_TO_EDGE)),et(r,()=>r.texParameteri(i,r.TEXTURE_WRAP_T,r.CLAMP_TO_EDGE)),et(r,()=>r.texParameteri(i,r.TEXTURE_MIN_FILTER,r.NEAREST)),et(r,()=>r.texParameteri(i,r.TEXTURE_MAG_FILTER,r.NEAREST)),D().getNumber("WEBGL_VERSION")===1?et(r,()=>r.texImage2D(i,0,o,t,e,0,n,s,null)):et(r,()=>r.texStorage2D(i,1,o,t,e)),et(r,()=>r.bindTexture(r.TEXTURE_2D,null)),{texture:a,texShape:[e,t]}}function _h(r){return r.internalFormatFloat}function IT(r,t,e,o){let[n,s]=hs(t,e);return qc(r,n,s,_h(o),o.textureFormatFloat,r.FLOAT)}function Fh(r){return r.internalFormatHalfFloat}function vT(r,t,e,o){let[n,s]=hs(t,e);return qc(r,n,s,Fh(o),o.textureFormatFloat,o.textureTypeHalfFloat)}function Oh(r){return r.downloadTextureFormat}function kT(r,t,e,o){let[n,s]=hs(t,e);return qc(r,n,s,Oh(o),r.RGBA,r.UNSIGNED_BYTE)}function Ph(r){return r.internalFormatPackedFloat}function ET(r,t,e,o){let[n,s]=Wr(t,e);return qc(r,n,s,Ph(o),r.RGBA,r.FLOAT)}function Lh(r){return r.internalFormatPackedHalfFloat}function $T(r,t,e,o){let[n,s]=Wr(t,e);return qc(r,n,s,Lh(o),r.RGBA,o.textureTypeHalfFloat)}function RT(r,t,e){return et(r,()=>r.bindBuffer(r.ARRAY_BUFFER,e)),$h(r,t,"clipSpacePos",e,3,20,0)&&$h(r,t,"uv",e,2,20,12)}function AT(r,t,e,o,n,s){et(r,()=>r.bindTexture(r.TEXTURE_2D,t));let a,i,c;n instanceof Uint8Array?(a=new Uint8Array(e*o*4),i=r.UNSIGNED_BYTE,c=r.RGBA):(a=new Float32Array(e*o*4),i=r.FLOAT,c=s.internalFormatPackedFloat),a.set(n),D().getNumber("WEBGL_VERSION")===2?et(r,()=>r.texSubImage2D(r.TEXTURE_2D,0,0,0,e,o,r.RGBA,i,a)):et(r,()=>r.texImage2D(r.TEXTURE_2D,0,c,e,o,0,r.RGBA,i,a)),et(r,()=>r.bindTexture(r.TEXTURE_2D,null))}function DT(r,t,e){et(r,()=>r.bindTexture(r.TEXTURE_2D,t)),e.data instanceof Uint8Array?D().getNumber("WEBGL_VERSION")===2?et(r,()=>r.texSubImage2D(r.TEXTURE_2D,0,0,0,e.width,e.height,r.RGBA,r.UNSIGNED_BYTE,e.data)):et(r,()=>r.texImage2D(r.TEXTURE_2D,0,r.RGBA,e.width,e.height,0,r.RGBA,r.UNSIGNED_BYTE,e.data)):D().getNumber("WEBGL_VERSION")===2?et(r,()=>r.texSubImage2D(r.TEXTURE_2D,0,0,0,r.RGBA,r.UNSIGNED_BYTE,e)):et(r,()=>r.texImage2D(r.TEXTURE_2D,0,r.RGBA,r.RGBA,r.UNSIGNED_BYTE,e)),et(r,()=>r.bindTexture(r.TEXTURE_2D,null))}function _T(r,t,e,o){let n=r.createBuffer();et(r,()=>r.bindBuffer(r.PIXEL_PACK_BUFFER,n));let i=4*4*t*e;return et(r,()=>r.bufferData(r.PIXEL_PACK_BUFFER,i,r.STREAM_READ)),et(r,()=>r.readPixels(0,0,e,t,r.RGBA,r.FLOAT,0)),et(r,()=>r.bindBuffer(r.PIXEL_PACK_BUFFER,null)),n}function FT(r,t,e){let o=r,n=new Float32Array(e);return o.bindBuffer(o.PIXEL_PACK_BUFFER,t),o.getBufferSubData(o.PIXEL_PACK_BUFFER,0,n),o.bindBuffer(o.PIXEL_PACK_BUFFER,null),n}function OT(r,t,e,o){let[n,s]=hs(t,e),a=4,i=new Uint8Array(HN(t*e,a));return et(r,()=>r.readPixels(0,0,n,s,o.downloadTextureFormat,r.UNSIGNED_BYTE,i)),new Float32Array(i.buffer)}function PT(r,t,e,o,n,s,a,i){let c=r,l=new Float32Array(KN(s,a));return c.bindBuffer(c.PIXEL_PACK_BUFFER,t),c.getBufferSubData(c.PIXEL_PACK_BUFFER,0,l),c.bindBuffer(c.PIXEL_PACK_BUFFER,null),l}function LT(r,t,e){let o=new Float32Array(t*e*4);return et(r,()=>r.readPixels(0,0,e,t,r.RGBA,r.FLOAT,o)),o}var zi=class{constructor(t){this.outputTexture=null,this.program=null,this.disposed=!1,this.itemsToPoll=[];let e=D().getNumber("WEBGL_VERSION");if(t!=null?(this.gl=t,UN(e,t)):this.gl=Ke(e),t=this.gl,D().getNumber("WEBGL_VERSION")===2){let s=t;this.createVertexArray=()=>et(s,()=>s.createVertexArray()),this.bindVertexArray=a=>et(s,()=>s.bindVertexArray(a)),this.deleteVertexArray=a=>et(s,()=>s.deleteVertexArray(a)),this.getVertexArray=()=>et(s,()=>s.getParameter(s.VERTEX_ARRAY_BINDING))}else if(t!=null){let s=t.getExtension("OES_vertex_array_object");if(s==null)throw new Error("All WebGL1 implementations are expected to offer OES_vertex_array_object.");this.createVertexArray=()=>et(t,()=>s.createVertexArrayOES()),this.bindVertexArray=a=>et(t,()=>s.bindVertexArrayOES(a)),this.deleteVertexArray=a=>et(t,()=>s.deleteVertexArrayOES(a)),this.getVertexArray=()=>et(t,()=>t.getParameter(s.VERTEX_ARRAY_BINDING_OES))}let o="WEBGL_color_buffer_float",n="EXT_color_buffer_half_float";if(this.parallelCompilationExtension=this.gl.getExtension("KHR_parallel_shader_compile"),D().getNumber("WEBGL_VERSION")===1){let s="OES_texture_float",a="OES_texture_half_float";if(this.textureFloatExtension=Gc(this.gl,s),rr(this.gl,a))this.textureHalfFloatExtension=Gc(this.gl,a);else if(D().get("WEBGL_FORCE_F16_TEXTURES"))throw new Error("GL context does not support half float textures, yet the environment flag WEBGL_FORCE_F16_TEXTURES is set to true.");if(this.colorBufferFloatExtension=this.gl.getExtension(o),rr(this.gl,n))this.colorBufferHalfFloatExtension=Gc(this.gl,n);else if(D().get("WEBGL_FORCE_F16_TEXTURES"))throw new Error("GL context does not support color renderable half floats, yet the environment flag WEBGL_FORCE_F16_TEXTURES is set to true.")}else if(o="EXT_color_buffer_float",rr(this.gl,o))this.colorBufferFloatExtension=this.gl.getExtension(o);else if(rr(this.gl,n))this.colorBufferHalfFloatExtension=this.gl.getExtension(n);else throw new Error("GL context does not support color renderable floats");this.vertexBuffer=NT(this.gl),this.indexBuffer=TT(this.gl),this.framebuffer=rT(this.gl),this.textureConfig=Wc(this.gl,this.textureHalfFloatExtension)}get debug(){return D().getBool("DEBUG")}dispose(){if(this.disposed)return;this.program!=null&&console.warn("Disposing a GPGPUContext that still has a bound WebGLProgram. This is probably a resource leak, delete the program with GPGPUContext.deleteProgram before disposing."),this.outputTexture!=null&&console.warn("Disposing a GPGPUContext that still has a bound output matrix texture.  This is probably a resource leak, delete the output matrix texture with GPGPUContext.deleteMatrixTexture before disposing.");let t=this.gl;et(t,()=>t.finish()),et(t,()=>t.bindFramebuffer(t.FRAMEBUFFER,null)),et(t,()=>t.deleteFramebuffer(this.framebuffer)),et(t,()=>t.bindBuffer(t.ARRAY_BUFFER,null)),et(t,()=>t.bindBuffer(t.ELEMENT_ARRAY_BUFFER,null)),et(t,()=>t.deleteBuffer(this.indexBuffer)),this.disposed=!0}createFloat32MatrixTexture(t,e){return this.throwIfDisposed(),IT(this.gl,t,e,this.textureConfig)}createFloat16MatrixTexture(t,e){return this.throwIfDisposed(),vT(this.gl,t,e,this.textureConfig)}createUnsignedBytesMatrixTexture(t,e){return this.throwIfDisposed(),kT(this.gl,t,e,this.textureConfig)}uploadPixelDataToTexture(t,e){this.throwIfDisposed(),DT(this.gl,t,e)}uploadDenseMatrixToTexture(t,e,o,n){this.throwIfDisposed(),AT(this.gl,t,e,o,n,this.textureConfig)}createFloat16PackedMatrixTexture(t,e){return this.throwIfDisposed(),$T(this.gl,t,e,this.textureConfig)}createPackedMatrixTexture(t,e){return this.throwIfDisposed(),ET(this.gl,t,e,this.textureConfig)}deleteMatrixTexture(t){this.throwIfDisposed(),this.outputTexture===t&&(Rh(this.gl,this.framebuffer),this.outputTexture=null),et(this.gl,()=>this.gl.deleteTexture(t))}downloadByteEncodedFloatMatrixFromOutputTexture(t,e,o){return this.downloadMatrixDriver(t,()=>OT(this.gl,e,o,this.textureConfig))}downloadPackedMatrixFromBuffer(t,e,o,n,s,a){return PT(this.gl,t,e,o,n,s,a,this.textureConfig)}downloadFloat32MatrixFromBuffer(t,e){return FT(this.gl,t,e)}createBufferFromTexture(t,e,o){this.bindTextureToFrameBuffer(t);let n=_T(this.gl,e,o,this.textureConfig);return this.unbindTextureToFrameBuffer(),n}createAndWaitForFence(){let t=this.createFence(this.gl);return this.pollFence(t)}createFence(t){let e,o;if(D().getBool("WEBGL_FENCE_API_ENABLED")){let n=t,s=n.fenceSync(n.SYNC_GPU_COMMANDS_COMPLETE,0);t.flush(),o=()=>{let a=n.clientWaitSync(s,0,0);return a===n.ALREADY_SIGNALED||a===n.CONDITION_SATISFIED},e=s}else D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION")>0?(e=this.beginQuery(),this.endQuery(),o=()=>this.isQueryAvailable(e,D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION"))):o=()=>!0;return{query:e,isFencePassed:o}}downloadMatrixFromPackedTexture(t,e,o){return this.downloadMatrixDriver(t,()=>LT(this.gl,e,o))}createProgram(t){this.throwIfDisposed();let e=this.gl;this.vertexShader==null&&(this.vertexShader=wT(e));let o=YN(e);et(e,()=>e.attachShader(o,this.vertexShader)),et(e,()=>e.attachShader(o,t)),ZN(e,o);let n=Object.assign(o,{vao:this.createVertexArray()});return this.debug&&hp(e,n),n}buildVao(t){this.setProgram(t),this.bindVertexArray(t.vao);let e=this.gl;et(e,()=>e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,this.indexBuffer)),RT(e,t,this.vertexBuffer)}deleteProgram(t){this.throwIfDisposed(),t===this.program&&(this.program=null),t!=null&&(et(this.gl,()=>this.gl.deleteProgram(t)),this.deleteVertexArray(t.vao))}setProgram(t){this.throwIfDisposed(),this.program=t,this.program!=null&&this.debug&&hp(this.gl,this.program),et(this.gl,()=>this.gl.useProgram(t))}getUniformLocation(t,e,o=!0){return this.throwIfDisposed(),o?oT(this.gl,t,e):nT(this.gl,t,e)}getAttributeLocation(t,e){return this.throwIfDisposed(),et(this.gl,()=>this.gl.getAttribLocation(t,e))}getUniformLocationNoThrow(t,e){return this.throwIfDisposed(),this.gl.getUniformLocation(t,e)}setInputMatrixTexture(t,e,o){this.throwIfDisposed(),this.throwIfNoProgram(),sT(this.gl,t,e,o)}setOutputMatrixTexture(t,e,o){this.setOutputMatrixTextureDriver(t,o,e)}setOutputPackedMatrixTexture(t,e,o){this.throwIfDisposed();let[n,s]=Wr(e,o);this.setOutputMatrixTextureDriver(t,n,s)}setOutputMatrixWriteRegion(t,e,o,n){this.setOutputMatrixWriteRegionDriver(o,t,n,e)}setOutputPackedMatrixWriteRegion(t,e,o,n){throw new Error("setOutputPackedMatrixWriteRegion not implemented.")}debugValidate(){this.program!=null&&hp(this.gl,this.program),Uc(this.gl)}executeProgram(){this.throwIfDisposed(),this.throwIfNoProgram();let t=this.gl;if(this.debug){let e=this.getVertexArray();console.assert(e===this.program.vao,"VAO changed between setProgram and executeProgram!"),this.debugValidate()}et(t,()=>t.drawElements(t.TRIANGLES,6,t.UNSIGNED_SHORT,0))}blockUntilAllProgramsCompleted(){this.throwIfDisposed(),et(this.gl,()=>this.gl.finish())}getQueryTimerExtension(){return this.disjointQueryTimerExtension==null&&(this.disjointQueryTimerExtension=Gc(this.gl,D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION")===2?"EXT_disjoint_timer_query_webgl2":"EXT_disjoint_timer_query")),this.disjointQueryTimerExtension}getQueryTimerExtensionWebGL2(){return this.getQueryTimerExtension()}getQueryTimerExtensionWebGL1(){return this.getQueryTimerExtension()}beginQuery(){if(D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION")===2){let o=this.gl,n=this.getQueryTimerExtensionWebGL2(),s=o.createQuery();return o.beginQuery(n.TIME_ELAPSED_EXT,s),s}let t=this.getQueryTimerExtensionWebGL1(),e=t.createQueryEXT();return t.beginQueryEXT(t.TIME_ELAPSED_EXT,e),e}endQuery(){if(D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION")===2){let e=this.gl,o=this.getQueryTimerExtensionWebGL2();e.endQuery(o.TIME_ELAPSED_EXT);return}let t=this.getQueryTimerExtensionWebGL1();t.endQueryEXT(t.TIME_ELAPSED_EXT)}async waitForQueryAndGetTime(t){return await y.repeatedTry(()=>this.disposed||this.isQueryAvailable(t,D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION"))),this.getQueryTime(t,D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION"))}getQueryTime(t,e){if(e===0)return null;if(e===2){let o=this.gl;return o.getQueryParameter(t,o.QUERY_RESULT)/1e6}else{let o=this.getQueryTimerExtensionWebGL1();return o.getQueryObjectEXT(t,o.QUERY_RESULT_EXT)/1e6}}isQueryAvailable(t,e){if(e===0)return!0;if(e===2){let o=this.gl,n=this.getQueryTimerExtensionWebGL2(),s=o.getQueryParameter(t,o.QUERY_RESULT_AVAILABLE);return this.disjoint==null&&(this.disjoint=this.gl.getParameter(n.GPU_DISJOINT_EXT)),s&&!this.disjoint}else{let o=this.getQueryTimerExtensionWebGL1(),n=o.getQueryObjectEXT(t,o.QUERY_RESULT_AVAILABLE_EXT);return this.disjoint==null&&(this.disjoint=this.gl.getParameter(o.GPU_DISJOINT_EXT)),n&&!this.disjoint}}pollFence(t){return new Promise(e=>{this.addItemToPoll(()=>t.isFencePassed(),()=>e())})}pollItems(){let t=nV(this.itemsToPoll.map(e=>e.isDoneFn));for(let e=0;e<=t;++e){let{resolveFn:o}=this.itemsToPoll[e];o()}this.itemsToPoll=this.itemsToPoll.slice(t+1)}addItemToPoll(t,e){if(this.itemsToPoll.push({isDoneFn:t,resolveFn:e}),this.itemsToPoll.length>1)return;let o;"setTimeoutCustom"in D().platform&&(o=D().platform.setTimeoutCustom.bind(D().platform)),y.repeatedTry(()=>(this.pollItems(),this.itemsToPoll.length===0),()=>0,null,o)}bindTextureToFrameBuffer(t){this.throwIfDisposed(),gp(this.gl,t,this.framebuffer),this.debug&&Uc(this.gl)}unbindTextureToFrameBuffer(){this.outputTexture!=null?(gp(this.gl,this.outputTexture,this.framebuffer),this.debug&&Uc(this.gl)):Rh(this.gl,this.framebuffer)}downloadMatrixDriver(t,e){this.bindTextureToFrameBuffer(t);let o=e();return this.unbindTextureToFrameBuffer(),o}setOutputMatrixTextureDriver(t,e,o){this.throwIfDisposed();let n=this.gl;gp(n,t,this.framebuffer),this.debug&&Uc(n),this.outputTexture=t,et(n,()=>n.viewport(0,0,e,o)),et(n,()=>n.scissor(0,0,e,o))}setOutputMatrixWriteRegionDriver(t,e,o,n){this.throwIfDisposed(),et(this.gl,()=>this.gl.scissor(t,e,o,n))}throwIfDisposed(){if(this.disposed)throw new Error("Attempted to use disposed GPGPUContext.")}throwIfNoProgram(){if(this.program==null)throw new Error("No GPU program is currently set.")}};function nV(r){let t=0;for(;t<r.length&&r[t]();++t);return t-1}var{addImpl:BT,bincountImpl:Ip,bincountReduceImpl:VT,bitwiseAndImpl:MT,castImpl:zT,ceilImpl:WT,concatImpl:GT,equalImpl:UT,expImpl:HT,expm1Impl:KT,floorImpl:qT,gatherNdImpl:jT,gatherV2Impl:XT,greaterImpl:YT,greaterEqualImpl:ZT,lessImpl:QT,lessEqualImpl:JT,linSpaceImpl:tI,logImpl:eI,maxImpl:rI,maximumImpl:oI,minimumImpl:nI,multiplyImpl:sI,negImpl:aI,notEqualImpl:iI,prodImpl:cI,raggedGatherImpl:lI,raggedRangeImpl:uI,raggedTensorToTensorImpl:pI,rangeImpl:mI,rsqrtImpl:fI,scatterImpl:dI,sigmoidImpl:hI,simpleAbsImpl:vp,sliceImpl:gI,sparseFillEmptyRowsImpl:xI,sparseReshapeImpl:yI,sparseSegmentReductionImpl:kp,sqrtImpl:bI,staticRegexReplaceImpl:CI,stridedSliceImpl:SI,stringNGramsImpl:wI,stringSplitImpl:NI,stringToHashBucketFastImpl:TI,subImpl:II,tileImpl:vI,topKImpl:kI,transposeImpl:bs,uniqueImpl:EI}=ph;function Bh(r,t){return["x","y","z","w","u","v"].slice(0,t).map(e=>`${r}.${e}`)}function Xt(r,t){return t===1?[r]:Bh(r,t)}function $I(r,t){if(r===1)return"rc";let e="";for(let o=0;o<r;o++)e+=t[o],o<r-1&&(e+=",");return e}var Ep=class{constructor(t){if(this.variableNames=["A"],this.packedInputs=!1,this.packedOutput=!0,this.outputShape=t,this.rank=t.length,this.enableShapeUniforms=At(this.outputShape.length),this.rank===0)this.userCode=`
        void main() {
          setOutput(vec4(getA(), 0., 0., 0.));
        }
      `;else{let e=Xt("rc",this.rank),o=mt(this.rank),n=this.getOutOfBoundsCondition(e),s=this.getSetup(e),a=this.getOutput(e);this.userCode=`
        void main() {
          ${o} rc = getOutputCoords();

          if(${n}) {
            setOutput(vec4(0));
          } else {
            ${s}

            setOutput(vec4(${a}));
          }
        }
      `}}getSourceCoordsArr(t){let e=[];for(let o=0;o<=1;o++)for(let n=0;n<=1;n++){let s=`${o===0?"r":"rp1"}, ${n===0?"c":"cp1"}`;for(let a=2;a<this.rank;a++)s=`${t[t.length-1-a]},`+s;e.push(s)}return e}getOutOfBoundsCondition(t){if(this.rank===1)return`rc > ${this.enableShapeUniforms?"outShape":this.outputShape[0]}`;let e="";for(let o=this.rank-2;o<this.rank;o++)e+=`${t[o]} >= ${this.enableShapeUniforms?`outShape[${o}]`:this.outputShape[o]}`,o<this.rank-1&&(e+="||");return e}getSetup(t){if(this.rank===1)return"";let e=t.slice(-2),o=this.enableShapeUniforms?`outShape[${this.rank} - 1]`:this.outputShape[this.rank-1],n=this.enableShapeUniforms?`outShape[${this.rank} - 2]`:this.outputShape[this.rank-2];return`
      int r = ${e[0]};
      int c = ${e[1]};
      int rp1 = r + 1;
      int cp1 = c + 1;

      bool cEdge = cp1 >= ${o};
      bool rEdge = rp1 >= ${n};
    `}getOutput(t){let e=this.getSourceCoordsArr(t);return this.rank===1?`getA(rc), (rc + 1 >= ${this.enableShapeUniforms?"outShape":this.outputShape[0]} ? 0. : getA(rc + 1)), 0, 0`:`getA(${e[0]}),
            cEdge ? 0. : getA(${e[1]}),
            rEdge ? 0. : getA(${e[2]}),
            rEdge || cEdge ? 0. : getA(${e[3]})`}};var Wi=class{constructor(t,e){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"inputShape",type:"ivec3"}],this.outputShape=t,this.enableShapeUniforms=At(this.outputShape.length);let o="";for(let n=0;n<4;n++){let s="thisRC = rc;";n%2===1&&(s+="thisRC.z += 1;"),n>1&&(s+="thisRC.y += 1;"),o+=`
        ${s}
        ${n>0?"if(thisRC.y < rows && thisRC.z < cols){":""}
          int flatIndex = getFlatIndex(thisRC);

          ivec3 inputRC = inputCoordsFromReshapedOutCoords(flatIndex);
          vec2 inputRCInnerDims = vec2(float(inputRC.y),float(inputRC.z));

          result[${n}] =
            getChannel(getA(inputRC.x, inputRC.y, inputRC.z), inputRCInnerDims);
        ${n>0?"}":""}
      `}this.userCode=`
      ${sV(e,this.enableShapeUniforms)}
      ${this.enableShapeUniforms?Oi():Fi(t)}

      void main() {
        ivec3 rc = getOutputCoords();

        vec4 result = vec4(0.);

        ivec3 thisRC;
        int rows = ${this.enableShapeUniforms?"outShape[1]":t[1]};
        int cols = ${this.enableShapeUniforms?"outShape[2]":t[2]};

        ${o}

        setOutput(result);
      }
    `}};function sV(r,t){return`
    ivec3 inputCoordsFromReshapedOutCoords(int index) {
      ${t?fT(["r","c","d"],"inputShape"):wr(["r","c","d"],r)}
      return ivec3(r, c, d);
    }
  `}var $p=class{constructor(t){this.gpgpu=t,this.numUsedTextures=0,this.numFreeTextures=0,this._numBytesAllocated=0,this._numBytesFree=0,this.freeTextures={},this.usedTextures={},this.logEnabled=!1}acquireTexture(t,e,o){let n=AI(e,o),s=DI(t,n,o);s in this.freeTextures||(this.freeTextures[s]=[]),s in this.usedTextures||(this.usedTextures[s]=[]);let a=RI(t,n,this.gpgpu.gl,this.gpgpu.textureConfig,o);if(this.freeTextures[s].length>0){this.numFreeTextures--,this.numUsedTextures++,this._numBytesFree-=a,this.log();let c=this.freeTextures[s].pop();return this.usedTextures[s].push(c),c}let i;return n===fe.PACKED_2X2_FLOAT32?i=this.gpgpu.createPackedMatrixTexture(t[0],t[1]):n===fe.PACKED_2X2_FLOAT16?i=this.gpgpu.createFloat16PackedMatrixTexture(t[0],t[1]):n===fe.UNPACKED_FLOAT32?i=this.gpgpu.createFloat32MatrixTexture(t[0],t[1]):n===fe.UNPACKED_FLOAT16?i=this.gpgpu.createFloat16MatrixTexture(t[0],t[1]):n===fe.PACKED_4X1_UNSIGNED_BYTE&&(i=this.gpgpu.createUnsignedBytesMatrixTexture(t[0],t[1])),this.usedTextures[s].push(i),this.numUsedTextures++,this._numBytesAllocated+=a,this.log(),i}releaseTexture(t,e,o,n){if(this.freeTextures==null)return;let s=AI(o,n),a=DI(e,s,n);a in this.freeTextures||(this.freeTextures[a]=[]);let i=RI(e,s,this.gpgpu.gl,this.gpgpu.textureConfig,n),c=D().getNumber("WEBGL_DELETE_TEXTURE_THRESHOLD");c!==-1&&this._numBytesAllocated>c?(this.gpgpu.deleteMatrixTexture(t.texture),this._numBytesAllocated-=i):(this.freeTextures[a].push(t),this.numFreeTextures++,this._numBytesFree+=i),this.numUsedTextures--;let l=this.usedTextures[a],u=l&&l.indexOf(t);if(u==null||u<0)throw new Error("Cannot release a texture that was never provided by this texture manager");l[u]=l[l.length-1],l.pop(),this.log()}log(){if(!this.logEnabled)return;let t=this.numFreeTextures+this.numUsedTextures;console.log("Free/Used",`${this.numFreeTextures} / ${this.numUsedTextures}`,`(${t})`);let e=this._numBytesFree/this._numBytesAllocated;console.log(`Bytes allocated: ${this._numBytesAllocated}`),console.log(`Bytes unused: ${this._numBytesFree} (${Math.round(100*e)}%)`)}get numBytesAllocated(){return this._numBytesAllocated}get numBytesFree(){return this._numBytesFree}getNumUsedTextures(){return this.numUsedTextures}getNumFreeTextures(){return this.numFreeTextures}dispose(){if(this.freeTextures!=null){for(let t in this.freeTextures)this.freeTextures[t].forEach(e=>{this.gpgpu.deleteMatrixTexture(e.texture)});for(let t in this.usedTextures)this.usedTextures[t].forEach(e=>{this.gpgpu.deleteMatrixTexture(e.texture)});this.freeTextures=null,this.usedTextures=null,this.numUsedTextures=0,this.numFreeTextures=0,this._numBytesAllocated=0,this._numBytesFree=0}}};function aV(r,t){let e=r;if(t===e.R32F)return 4;if(t===e.R16F)return 2;if(t===e.RGBA32F)return 16;if(t===r.RGBA)return 16;if(t===e.RGBA16F)return 8;if(t===e.RGBA8)return 4;throw new Error(`Unknown internal format ${t}`)}function RI(r,t,e,o,n){let s=iV(t,o),a;if(n){let[c,l]=Wr(r[0],r[1]);a=c*l}else{let[c,l]=hs(r[0],r[1]);a=c*l}let i=aV(e,s);return a*i}function iV(r,t){switch(r){case fe.PACKED_2X2_FLOAT32:return Ph(t);case fe.PACKED_2X2_FLOAT16:return Lh(t);case fe.UNPACKED_FLOAT32:return _h(t);case fe.UNPACKED_FLOAT16:return Fh(t);case fe.PACKED_4X1_UNSIGNED_BYTE:return Oh(t);default:throw new Error(`Unknown physical texture type ${r}`)}}function cV(r){return D().getBool("WEBGL_RENDER_FLOAT32_ENABLED")?r?fe.PACKED_2X2_FLOAT32:fe.UNPACKED_FLOAT32:r?fe.PACKED_2X2_FLOAT16:fe.UNPACKED_FLOAT16}function AI(r,t){if(r===Se.UPLOAD)return fe.PACKED_2X2_FLOAT32;if(r===Se.RENDER||r==null)return cV(t);if(r===Se.DOWNLOAD||r===Se.PIXELS)return fe.PACKED_4X1_UNSIGNED_BYTE;throw new Error(`Unknown logical texture type ${r}`)}function DI(r,t,e){return`${r[0]}_${r[1]}_${t}_${e}`}var de=class{constructor(t,e){this.variableNames=["A"],this.outputShape=t,this.enableShapeUniforms=At(this.outputShape.length),this.userCode=`
      float unaryOperation(float x) {
        ${e}
      }

      void main() {
        float x = getAAtOutCoords();
        float y = unaryOperation(x);

        setOutput(y);
      }
    `}},oe="if (isnan(x)) return x;",_I="return x;",Vh="return abs(x);";var FI="return (x >= 0.0) ? x : (exp(x) - 1.0);",OI=oe+`
  return (x < 0.0) ? 0.0 : x;
`,PI=oe+`
  return (x < 0.0) ? 0.0 : min(6.0, x);
`,Ur="return x;",LI="return 1.0 / (1.0 + exp(-1.0 * x));";var VI="return x;",MI=`
  vec4 result;

  result.r = (x.r >= 0.0) ? x.r : (exp(x.r) - 1.0);
  result.g = (x.g >= 0.0) ? x.g : (exp(x.g) - 1.0);
  result.b = (x.b >= 0.0) ? x.b : (exp(x.b) - 1.0);
  result.a = (x.a >= 0.0) ? x.a : (exp(x.a) - 1.0);

  return result;
`,zI=`
  vec4 result = x * vec4(greaterThanEqual(x, vec4(0.0)));
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,WI=`
  vec4 result = min(x, vec4(6.)) * vec4(greaterThanEqual(x, vec4(0.0)));
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,GI="return 1.0 / (1.0 + exp(-1.0 * x));",Le=class{constructor(t,e){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=t,this.enableShapeUniforms=At(this.outputShape.length),this.userCode=`
      vec4 unaryOperation(vec4 x) {
        ${e}
      }

      void main() {
        vec4 x = getAAtOutCoords();
        vec4 y = unaryOperation(x);

        setOutput(y);
      }
    `}};var Rp=class{constructor(t){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!1,this.outputShape=t,this.enableShapeUniforms=At(this.outputShape.length);let e=t.length,o=Xt("rc",e),n=mt(e),s=$I(e,o),a=o.slice(-2),i=e<=1?"rc":`vec2(${a.join(",")})`;this.userCode=`
      void main() {
        ${n} rc = getOutputCoords();
        vec4 packedInput = getA(${s});

        setOutput(getChannel(packedInput, ${i}));
      }
    `}};var uV=be.whereImpl,pV=1e-7,mV=1e-4,Ap={};function fV(r){return r in Ap||(Ap[r]={}),Ap[r]}var dV=D().getNumber("CPU_HANDOFF_SIZE_THRESHOLD"),hV=600;function gV(){return D().global.screen==null?1024:D().global.screen.height*D().global.screen.width*window.devicePixelRatio*hV/1024/1024}var jc=class r extends qr{nextDataId(){return r.nextDataId++}constructor(t){if(super(),this.pendingRead=new WeakMap,this.pendingDisposal=new WeakSet,this.dataRefCount=new WeakMap,this.numBytesInGPU=0,this.uploadWaitMs=0,this.downloadWaitMs=0,this.lastGlFlushTime=0,this.warnedAboutMemory=!1,this.pendingDeletes=0,this.disposed=!1,!D().getBool("HAS_WEBGL"))throw new Error("WebGL is not supported on this device");let e;if(t!=null){if(t instanceof zi)e=t;else{let o=Ke(D().getNumber("WEBGL_VERSION"),t);e=new zi(o)}this.binaryCache={},this.gpgpuCreatedLocally=!1}else{let o=Ke(D().getNumber("WEBGL_VERSION"));e=new zi(o),this.binaryCache=fV(D().getNumber("WEBGL_VERSION")),this.gpgpuCreatedLocally=!0}this.gpgpu=e,this.canvas=this.gpgpu.gl.canvas,this.textureManager=new $p(this.gpgpu),this.numMBBeforeWarning=gV(),this.texData=new Go(this,ir())}numDataIds(){return this.texData.numDataIds()-this.pendingDeletes}writeTexture(t,e,o,n,s,a){let i=this.makeTensorInfo(e,o),c=this.texData.get(i.dataId);c.isPacked=!1,c.texture={texture:t,texShape:[n,s]},c.texShape=[n,s];let l=Hc(e),u=new Kc(l,!1,a),p=this.runWebGLProgram(u,[i],o,[[n,s]]);return p.shape=e,c.texture=null,this.disposeIntermediateTensorInfo(i),p.dataId}write(t,e,o){if((D().getBool("WEBGL_CHECK_NUMERICAL_PROBLEMS")||D().getBool("DEBUG"))&&this.checkNumericalProblems(t),o==="complex64"&&t!=null)throw new Error("Cannot write to a complex64 dtype. Please use tf.complex(real, imag).");let n={id:this.nextDataId()};return this.texData.set(n,{shape:e,dtype:o,values:t,usage:Se.UPLOAD,refCount:1}),n}refCount(t){return this.texData.has(t)?this.texData.get(t).refCount:0}incRef(t){let e=this.texData.get(t);e.refCount++}decRef(t){if(this.texData.has(t)){let e=this.texData.get(t);e.refCount--}}move(t,e,o,n,s){if(D().getBool("DEBUG")&&this.checkNumericalProblems(e),n==="complex64")throw new Error("Cannot write to a complex64 dtype. Please use tf.complex(real, imag).");this.texData.set(t,{shape:o,dtype:n,values:e,usage:Se.UPLOAD,refCount:s})}disposeIntermediateTensorInfo(t){this.disposeData(t.dataId)}readSync(t){let e=this.texData.get(t),{values:o,dtype:n,complexTensorInfos:s,slice:a,shape:i,isPacked:c}=e;if(a!=null){let m;c?m=new Le(i,Ur):m=new de(i,Ur);let f=this.runWebGLProgram(m,[{dataId:t,shape:i,dtype:n}],n),d=this.readSync(f.dataId);return this.disposeIntermediateTensorInfo(f),d}if(o!=null)return this.convertAndCacheOnCPU(t);if(n==="string")return o;let l=this.activeTimers!=null,u;l&&(u=y.now());let p;if(n==="complex64"){let m=this.readSync(s.real.dataId),f=this.readSync(s.imag.dataId);p=I.mergeRealAndImagArrays(m,f)}else p=this.getValuesFromTexture(t);return l&&(this.downloadWaitMs+=y.now()-u),this.convertAndCacheOnCPU(t,p)}async read(t){if(this.pendingRead.has(t)){let d=this.pendingRead.get(t);return new Promise(g=>d.push(g))}let e=this.texData.get(t),{values:o,shape:n,slice:s,dtype:a,complexTensorInfos:i,isPacked:c}=e;if(s!=null){let d;c?d=new Le(n,Ur):d=new de(n,Ur);let g=this.runWebGLProgram(d,[{dataId:t,shape:n,dtype:a}],a),h=this.read(g.dataId);return this.disposeIntermediateTensorInfo(g),h}if(o!=null)return this.convertAndCacheOnCPU(t);if(D().getBool("DEBUG")&&!D().getBool("WEBGL_DOWNLOAD_FLOAT_ENABLED")&&D().getNumber("WEBGL_VERSION")===2)throw new Error("tensor.data() with WEBGL_DOWNLOAD_FLOAT_ENABLED=false and WEBGL_VERSION=2 not yet supported.");let l=null,u;if(a!=="complex64"&&D().get("WEBGL_BUFFER_SUPPORTED")){u=this.decode(t);let d=this.texData.get(u.dataId);l=this.gpgpu.createBufferFromTexture(d.texture.texture,...zc(n))}this.pendingRead.set(t,[]),a!=="complex64"&&await this.gpgpu.createAndWaitForFence();let p;if(a==="complex64"){let d=await Promise.all([this.read(i.real.dataId),this.read(i.imag.dataId)]),g=d[0],h=d[1];p=I.mergeRealAndImagArrays(g,h)}else if(l==null)p=this.getValuesFromTexture(t);else{let d=y.sizeFromShape(n);p=this.gpgpu.downloadFloat32MatrixFromBuffer(l,d)}if(u!=null&&this.disposeIntermediateTensorInfo(u),l!=null){let d=this.gpgpu.gl;et(d,()=>d.deleteBuffer(l))}let m=this.convertAndCacheOnCPU(t,p),f=this.pendingRead.get(t);return this.pendingRead.delete(t),f.forEach(d=>d(m)),this.pendingDisposal.has(t)&&(this.pendingDisposal.delete(t),this.disposeData(t)&&ir().removeDataId(t,this),this.pendingDeletes--),m}readToGPU(t,e={}){let o=this.texData.get(t),{values:n,shape:s,slice:a,dtype:i,isPacked:c,texture:l}=o;if(i==="complex64")throw new Error("Does not support reading texture for complex64 dtype.");if(a!=null){let f;c?f=new Le(s,Ur):f=new de(s,Ur);let d=this.runWebGLProgram(f,[{dataId:t,shape:s,dtype:i}],i),g=this.readToGPU(d,e);return this.disposeIntermediateTensorInfo(d),g}if(l==null)throw n!=null?new Error("Data is not on GPU but on CPU."):new Error("There is no data on GPU or CPU.");let u=this.decode(t,e.customTexShape),p=ir().makeTensorFromTensorInfo(u),m=this.texData.get(u.dataId);return Object.assign({tensorRef:p},m.texture)}bufferSync(t){let e=this.readSync(t.dataId);if(t.dtype==="string")try{let o=e.map(n=>y.decodeString(n));return rt(t.shape,t.dtype,o)}catch{throw new Error("Failed to decode encoded string bytes into utf-8")}return rt(t.shape,t.dtype,e)}checkNumericalProblems(t){if(t!=null)for(let e=0;e<t.length;e++){let o=t[e];if(!qN(o))throw D().getBool("WEBGL_RENDER_FLOAT32_CAPABLE")?Error(`The value ${o} cannot be represented with your current settings. Consider enabling float32 rendering: 'tf.env().set('WEBGL_RENDER_FLOAT32_ENABLED', true);'`):Error(`The value ${o} cannot be represented on this device.`)}}getValuesFromTexture(t){let{shape:e,dtype:o,isPacked:n}=this.texData.get(t),s=y.sizeFromShape(e);if(D().getBool("WEBGL_DOWNLOAD_FLOAT_ENABLED")){let m=this.decode(t),f=this.texData.get(m.dataId),d=this.gpgpu.downloadMatrixFromPackedTexture(f.texture.texture,...zc(e)).subarray(0,s);return this.disposeIntermediateTensorInfo(m),d}let a=D().getBool("WEBGL_PACK")&&n===!0,i=a?Hc(e):e,c=a?new Np(i):new wp(i),l=this.runWebGLProgram(c,[{shape:i,dtype:o,dataId:t}],"float32"),u=this.texData.get(l.dataId),p=this.gpgpu.downloadByteEncodedFloatMatrixFromOutputTexture(u.texture.texture,u.texShape[0],u.texShape[1]).subarray(0,s);return this.disposeIntermediateTensorInfo(l),p}timerAvailable(){return D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE")>0}time(t){let e=this.activeTimers,o=[],n=!1;this.programTimersStack==null?(this.programTimersStack=o,n=!0):this.activeTimers.push(o),this.activeTimers=o,t();let s=y.flatten(this.activeTimers.map(c=>c.query)).filter(c=>c!=null),a=y.flatten(this.activeTimers.map(c=>c.name)).filter(c=>c!=null);this.activeTimers=e,n&&(this.programTimersStack=null);let i={uploadWaitMs:this.uploadWaitMs,downloadWaitMs:this.downloadWaitMs,kernelMs:null,wallMs:null};return(async()=>{if(D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE")>0){let c=await Promise.all(s);i.kernelMs=y.sum(c),i.getExtraProfileInfo=()=>c.map((l,u)=>({name:a[u],ms:l})).map(l=>`${l.name}: ${l.ms}`).join(", ")}else i.kernelMs={error:"WebGL query timers are not supported in this environment."};return this.uploadWaitMs=0,this.downloadWaitMs=0,i})()}memory(){return{unreliable:!1,numBytesInGPU:this.numBytesInGPU,numBytesInGPUAllocated:this.textureManager.numBytesAllocated,numBytesInGPUFree:this.textureManager.numBytesFree}}startTimer(){return D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE")>0?this.gpgpu.beginQuery():{startMs:y.now(),endMs:null}}endTimer(t){return D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE")>0?(this.gpgpu.endQuery(),t):(t.endMs=y.now(),t)}async getQueryTime(t){if(D().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE")>0)return this.gpgpu.waitForQueryAndGetTime(t);let e=t;return e.endMs-e.startMs}disposeData(t,e=!1){if(this.pendingDisposal.has(t))return!1;if(!this.texData.has(t))return!0;if(e?this.texData.get(t).refCount=0:this.texData.get(t).refCount--,!e&&this.texData.get(t).refCount>0)return!1;if(this.pendingRead.has(t))return this.pendingDisposal.add(t),this.pendingDeletes++,!1;this.releaseGPUData(t);let{complexTensorInfos:o}=this.texData.get(t);return o!=null&&(this.disposeData(o.real.dataId,e),this.disposeData(o.imag.dataId,e)),this.texData.delete(t),!0}releaseGPUData(t){let{texture:e,dtype:o,texShape:n,usage:s,isPacked:a,slice:i}=this.texData.get(t),c=i&&i.origDataId||t,l=this.dataRefCount.get(c);l>1?this.dataRefCount.set(c,l-1):(this.dataRefCount.delete(c),e!=null&&(this.numBytesInGPU-=this.computeBytes(n,o),this.textureManager.releaseTexture(e,n,s,a)));let u=this.texData.get(t);u.texture=null,u.texShape=null,u.isPacked=!1,u.slice=null}getTexture(t){return this.uploadToGPU(t),this.texData.get(t).texture.texture}getDataInfo(t){return this.texData.get(t)}shouldExecuteOnCPU(t,e=dV){return D().getBool("WEBGL_CPU_FORWARD")&&t.every(o=>this.texData.get(o.dataId).texture==null&&y.sizeFromShape(o.shape)<e)}getGPGPUContext(){return this.gpgpu}where(t){I.warn("tf.where() in webgl locks the UI thread. Call tf.whereAsync() instead");let e=t.dataSync();return uV(t.shape,e)}packedUnaryOp(t,e,o){let n=new Le(t.shape,e),s=this.compileAndRun(n,[t],o);return ir().makeTensorFromTensorInfo(s)}abs(t){if(this.shouldExecuteOnCPU([t])&&t.dtype!=="complex64"){let n=vp(this.texData.get(t.dataId).values);return this.makeOutput(t.shape,t.dtype,n)}if(D().getBool("WEBGL_PACK_UNARY_OPERATIONS"))return this.packedUnaryOp(t,Vh,t.dtype);let e=new de(t.shape,Vh),o=this.compileAndRun(e,[t]);return ir().makeTensorFromTensorInfo(o)}makeTensorInfo(t,e,o){let n;if(e==="string"&&o!=null&&o.length>0&&y.isString(o[0])){let s=o.map(a=>y.encodeString(a));n=this.write(s,t,e)}else n=this.write(o,t,e);return this.texData.get(n).usage=null,{dataId:n,shape:t,dtype:e}}makeOutput(t,e,o){return ir().makeTensorFromTensorInfo(this.makeTensorInfo(t,e,o),this)}unpackTensor(t){let e=new Rp(t.shape);return this.runWebGLProgram(e,[t],t.dtype)}packTensor(t){let e=new Ep(t.shape);return this.runWebGLProgram(e,[t],t.dtype,null,!0)}packedReshape(t,e){let o=[Po(t.shape),...Lo(t.shape)],n={dtype:t.dtype,shape:o,dataId:t.dataId},s=[Po(e),...Lo(e)],a=new Wi(s,o),i=!0,c=[o],l=this.runWebGLProgram(a,[n],t.dtype,c,i);return{dataId:l.dataId,shape:e,dtype:l.dtype}}decode(t,e){let o=this.texData.get(t),{isPacked:n,shape:s,dtype:a}=o;if(e!=null){let m=y.sizeFromShape(s),f=e[0]*e[1]*4;y.assert(m<=f,()=>"customTexShape is too small. Row * Column * 4 should be equal or larger than the size of the tensor data.")}let i=Hc(s),c;n?c=new Sp(i):c=new Cp(i);let l=!0,u=[e??zc(i)],p=this.runWebGLProgram(c,[{shape:i,dtype:a,dataId:t}],a,u,l,e);return{dtype:a,shape:s,dataId:p.dataId}}runWebGLProgram(t,e,o,n,s=!1,a){let i=this.makeTensorInfo(t.outputShape,o),c=this.texData.get(i.dataId);if(t.packedOutput&&(c.isPacked=!0),t.outPackingScheme===Oo.DENSE){let x=a??zc(t.outputShape);c.texShape=x.map(b=>b*2)}if(t.outTexUsage!=null&&(c.usage=t.outTexUsage),y.sizeFromShape(i.shape)===0)return c.values=y.getTypedArrayFromDType(i.dtype,0),i;let l=[],u=e.map(x=>{if(x.dtype==="complex64")throw new Error("GPGPUProgram does not support complex64 input. For complex64 dtypes, please separate the program into real and imaginary parts.");let b=this.texData.get(x.dataId);if(b.texture==null){if(!t.packedInputs&&y.sizeFromShape(x.shape)<=D().getNumber("WEBGL_SIZE_UPLOAD_UNIFORM"))return{shape:x.shape,texData:null,isUniform:!0,uniformValues:b.values};t.packedInputs&&(b.isPacked=!0,b.shape=x.shape)}if(this.uploadToGPU(x.dataId),!!b.isPacked!=!!t.packedInputs)x=b.isPacked?this.unpackTensor(x):this.packTensor(x),l.push(x),b=this.texData.get(x.dataId);else if(b.isPacked&&!gs(b.shape,x.shape)){let N=x,w=x.shape;x.shape=b.shape,x=this.packedReshape(x,w),l.push(x),b=this.texData.get(x.dataId),N.shape=w}return{shape:x.shape,texData:b,isUniform:!1}});this.uploadToGPU(i.dataId);let p={shape:i.shape,texData:c,isUniform:!1},m=ST(t,u,p),f=this.getAndSaveBinary(m,()=>bT(this.gpgpu,t,u,p)),d=this.activeTimers!=null,g;d&&(g=this.startTimer()),D().get("ENGINE_COMPILE_ONLY")||CT(this.gpgpu,f,u,p,n),l.forEach(x=>this.disposeIntermediateTensorInfo(x)),d&&(g=this.endTimer(g),this.activeTimers.push({name:t.constructor.name,query:this.getQueryTime(g)}));let h=D().getNumber("WEBGL_FLUSH_THRESHOLD");if(h>0){let x=y.now();x-this.lastGlFlushTime>h&&(this.gpgpu.gl.flush(),this.lastGlFlushTime=x)}if(!D().getBool("WEBGL_LAZILY_UNPACK")&&c.isPacked&&s===!1){let x=this.unpackTensor(i);return this.disposeIntermediateTensorInfo(i),x}return i}compileAndRun(t,e,o,n,s=!1){return o=o||e[0].dtype,this.runWebGLProgram(t,e,o,n,s)}getAndSaveBinary(t,e){return t in this.binaryCache||(this.binaryCache[t]=e()),this.binaryCache[t]}getTextureManager(){return this.textureManager}dispose(){this.disposed||(D().getBool("IS_TEST")||Object.keys(this.binaryCache).forEach(e=>{this.gpgpu.deleteProgram(this.binaryCache[e].webGLProgram),delete this.binaryCache[e]}),this.textureManager.dispose(),this.canvas!=null&&typeof HTMLCanvasElement<"u"&&this.canvas instanceof HTMLCanvasElement?this.canvas.remove():this.canvas=null,this.gpgpuCreatedLocally&&(this.gpgpu.program=null,this.gpgpu.dispose()),this.disposed=!0)}floatPrecision(){return this.floatPrecisionValue==null&&(this.floatPrecisionValue=dt(()=>{if(!D().get("WEBGL_RENDER_FLOAT32_ENABLED")){let t=D().getBool("DEBUG");D().set("DEBUG",!1);let e=this.abs(ct(1e-8)).dataSync()[0];if(D().set("DEBUG",t),e>0)return 32}return 16})),this.floatPrecisionValue}epsilon(){return this.floatPrecision()===32?pV:mV}uploadToGPU(t){let e=this.texData.get(t),{shape:o,dtype:n,values:s,texture:a,usage:i,isPacked:c}=e;if(a!=null)return;let l=this.activeTimers!=null,u;l&&(u=y.now());let p=e.texShape;if(p==null&&(p=aT(o,c),e.texShape=p),s!=null){let m=Hc(o),f,d=p[1],g=p[0],h=s instanceof Uint8Array||s instanceof Uint8ClampedArray;(c||!h)&&([d,g]=Wr(p[0],p[1])),c?f=new Tp(m,h):f=new Kc(m,h);let x=h?[g,d]:p,b=this.makeTensorInfo(x,n),N=this.texData.get(b.dataId);h?N.usage=Se.PIXELS:N.usage=Se.UPLOAD,N.texShape=x,this.gpgpu.uploadDenseMatrixToTexture(this.getTexture(b.dataId),d,g,s);let w=[[g,d]],$=this.runWebGLProgram(f,[b],n,w,!0),R=this.texData.get($.dataId);e.texShape=R.texShape,e.isPacked=R.isPacked,e.usage=R.usage,D().get("ENGINE_COMPILE_ONLY")?this.disposeData($.dataId):(e.texture=R.texture,e.values=null,this.texData.delete($.dataId)),this.disposeIntermediateTensorInfo(b),l&&(this.uploadWaitMs+=y.now()-u)}else{let m=this.acquireTexture(p,i,n,c);e.texture=m}}convertAndCacheOnCPU(t,e){let o=this.texData.get(t),{dtype:n}=o;return e!=null&&(o.values=xV(e,n)),o.values}acquireTexture(t,e,o,n){if(this.numBytesInGPU+=this.computeBytes(t,o),!this.warnedAboutMemory&&this.numBytesInGPU>this.numMBBeforeWarning*1024*1024){let s=(this.numBytesInGPU/1024/1024).toFixed(2);this.warnedAboutMemory=!0,console.warn(`High memory usage in GPU: ${s} MB, most likely due to a memory leak`)}return this.textureManager.acquireTexture(t,e,n)}computeBytes(t,e){return t[0]*t[1]*y.bytesPerElement(e)}checkCompileCompletion(){for(let[,t]of Object.entries(this.binaryCache))this.checkCompletion_(t)}async checkCompileCompletionAsync(){let t=[];if(this.gpgpu.parallelCompilationExtension){for(let[,e]of Object.entries(this.binaryCache))t.push(this.checkCompletionAsync_(e));return Promise.all(t)}else{for(let[,e]of Object.entries(this.binaryCache)){let o=new Promise(n=>{try{this.checkCompletion_(e),n(!0)}catch(s){throw s}});t.push(o)}return Promise.all(t)}}async checkCompletionAsync_(t){return this.gpgpu.gl.getProgramParameter(t.webGLProgram,this.gpgpu.parallelCompilationExtension.COMPLETION_STATUS_KHR)?this.checkCompletion_(t):(await Dd(),this.checkCompletionAsync_(t))}checkCompletion_(t){if(this.gpgpu.gl.getProgramParameter(t.webGLProgram,this.gpgpu.gl.LINK_STATUS)===!1)throw console.log(this.gpgpu.gl.getProgramInfoLog(t.webGLProgram)),this.gpgpu.gl.getShaderParameter(t.fragmentShader,this.gpgpu.gl.COMPILE_STATUS)===!1?(Eh(t.source,this.gpgpu.gl.getShaderInfoLog(t.fragmentShader)),new Error("Failed to compile fragment shader.")):new Error("Failed to link vertex and fragment shaders.");return!0}getUniformLocations(){for(let t of Object.values(this.binaryCache)){this.gpgpu.buildVao(t.webGLProgram);let{variablesLocations:e,customUniformLocations:o,infLoc:n,nanLoc:s,outShapeLocation:a,outShapeStridesLocation:i,outTexShapeLocation:c}=Dh(this.gpgpu,t.program,t.webGLProgram);t.variablesLocations=e,t.customUniformLocations=o,t.infLoc=n,t.nanLoc=s,t.outShapeLocation=a,t.outShapeStridesLocation=i,t.outTexShapeLocation=c}}createTensorFromGPUData(t,e,o){t.channels=t.channels||"RGBA";let{texture:n,height:s,width:a,channels:i}=t,c=ir().backend;if(!c.gpgpu.gl.isTexture(n))throw new Error("The texture is invalid. Also, please make sure the texture and the TFJS WebGL backend are using the same canvas. If you want to use your own custom canvas, you have to create and use the custom TFJS WebGL backend created from the canvas through 'new tf.MathBackendWebGL(customCanvas)'.");let l=c.writeTexture(n,e,o,s,a,i);return ir().makeTensorFromDataId(l,e,o,c)}};jc.nextDataId=0;function xV(r,t){if(t==="float32"||t==="complex64")return r;if(t==="int32"||t==="bool"){let e=t==="int32"?new Int32Array(r.length):new Uint8Array(r.length);for(let o=0;o<e.length;++o)e[o]=Math.round(r[o]);return e}else throw new Error(`Unknown dtype ${t}`)}wo.isBrowser()&&$l("webgl",()=>new jc,2);var Gi=`
  if (isnan(a)) return a;
  if (isnan(b)) return b;
`;var Be=class{constructor(t,e,o){this.variableNames=["A","B"],this.outputShape=I.assertAndGetBroadcastShape(e,o),this.enableShapeUniforms=At(this.outputShape.length),this.userCode=`
      float binaryOperation(float a, float b) {
        ${t}
      }

      void main() {
        float a = getAAtOutCoords();
        float b = getBAtOutCoords();
        setOutput(binaryOperation(a, b));
      }
    `}};var je=`
  result.r = isNaN.r ? NAN : result.r;
  result.g = isNaN.g ? NAN : result.g;
  result.b = isNaN.b ? NAN : result.b;
  result.a = isNaN.a ? NAN : result.a;
`;var qe=class{constructor(t,e,o,n=!1){this.variableNames=["A","B"],this.supportsBroadcasting=!0,this.packedInputs=!0,this.packedOutput=!0,this.outputShape=I.assertAndGetBroadcastShape(e,o);let s=this.outputShape.length;this.enableShapeUniforms=At(s);let a="";if(n)if(s===0||y.sizeFromShape(this.outputShape)===1)a=`
          result.y = 0.;
          result.z = 0.;
          result.w = 0.;
        `;else if(a=`
          ${mt(s)} coords = getOutputCoords();
        `,s===1)this.enableShapeUniforms?a+=`
            result.y = (coords + 1) >= outShape ? 0. : result.y;
            result.z = 0.;
            result.w = 0.;
          `:a+=`
            result.y = (coords + 1) >= ${this.outputShape[0]} ? 0. : result.y;
            result.z = 0.;
            result.w = 0.;
          `;else{let c=Xt("coords",s);this.enableShapeUniforms?a+=`
            bool nextRowOutOfBounds =
              (${c[s-2]} + 1) >= outShape[${s} - 2];
            bool nextColOutOfBounds =
              (${c[s-1]} + 1) >= outShape[${s} - 1];
            result.y = nextColOutOfBounds ? 0. : result.y;
            result.z = nextRowOutOfBounds ? 0. : result.z;
            result.w = nextColOutOfBounds || nextRowOutOfBounds ? 0. : result.w;
          `:a+=`
            bool nextRowOutOfBounds =
              (${c[s-2]} + 1) >= ${this.outputShape[s-2]};
            bool nextColOutOfBounds =
              (${c[s-1]} + 1) >= ${this.outputShape[s-1]};
            result.y = nextColOutOfBounds ? 0. : result.y;
            result.z = nextRowOutOfBounds ? 0. : result.z;
            result.w = nextColOutOfBounds || nextRowOutOfBounds ? 0. : result.w;
          `}this.userCode=`
      vec4 binaryOperation(vec4 a, vec4 b) {
        ${t}
      }

      void main() {
        vec4 a = getAAtOutCoords();
        vec4 b = getBAtOutCoords();

        vec4 result = binaryOperation(a, b);
        ${a}

        setOutput(result);
      }
    `}};function Yt(r){let{inputs:t,backend:e}=r,{x:o}=t;return e.incRef(o.dataId),{dataId:o.dataId,shape:o.shape,dtype:o.dtype}}var UI={kernelName:xo,backendName:"webgl",kernelFunc:Yt};function Ve(r){let{inputs:t,backend:e}=r,{real:o,imag:n}=t,s=e.makeTensorInfo(o.shape,"complex64"),a=e.texData.get(s.dataId),i=Yt({inputs:{x:o},backend:e}),c=Yt({inputs:{x:n},backend:e});return a.complexTensorInfos={real:i,imag:c},s}var HI={kernelName:Ms,backendName:"webgl",kernelFunc:Ve};var Mh="return (a < 0.) ? b * a : a;",zh=`
  vec4 aLessThanZero = vec4(lessThan(a, vec4(0.)));
  return (aLessThanZero * (b * a)) + ((vec4(1.0) - aLessThanZero) * a);
`;function yV(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{alpha:s}=o,a=e.makeTensorInfo([],"float32",y.createScalarValue(s,"float32")),i=D().getBool("WEBGL_PACK_BINARY_OPERATIONS")?new qe(zh,n.shape,a.shape):new Be(Mh,n.shape,a.shape),c=e.runWebGLProgram(i,[n,a],"float32");return e.disposeIntermediateTensorInfo(a),c}var KI={kernelName:fa,backendName:"webgl",kernelFunc:yV};var Wh="return (a < 0.) ? b * a : a;",Gh=`
  vec4 aLessThanZero = vec4(lessThan(a, vec4(0.)));
  return (aLessThanZero * (b * a)) + ((vec4(1.0) - aLessThanZero) * a);
`;function bV(r){let{inputs:t,backend:e}=r,{x:o,alpha:n}=t,s=D().getBool("WEBGL_PACK_BINARY_OPERATIONS")?new qe(Gh,o.shape,n.shape):new Be(Wh,o.shape,n.shape);return e.runWebGLProgram(s,[o,n],"float32")}var qI={kernelName:Ea,backendName:"webgl",kernelFunc:bV};var hr="if (isnan(x)) return x;";function nt({opSnippet:r,packedOpSnippet:t,cpuKernelImpl:e,dtype:o}){return({inputs:n,backend:s})=>{let{x:a}=n,i=s,c=o||a.dtype;if(i.shouldExecuteOnCPU([a])&&e!=null){let p=i.texData.get(a.dataId),m=e(p.values,c);return i.makeTensorInfo(a.shape,c,m)}let l=D().getBool("WEBGL_PACK_UNARY_OPERATIONS")&&t!=null,u;return l?u=new Le(a.shape,t):u=new de(a.shape,r),i.runWebGLProgram(u,[a],c)}}function Rt({opSnippet:r,packedOpSnippet:t,checkOutOfBounds:e=!1,supportsComplex:o=!1,cpuKernelImpl:n,dtype:s}){return({inputs:a,backend:i})=>{let{a:c,b:l}=a,u=i;if(o&&c.dtype==="complex64"){let d=u.texData.get(c.dataId),g=u.texData.get(l.dataId),[h,x]=[[d.complexTensorInfos.real,g.complexTensorInfos.real],[d.complexTensorInfos.imag,g.complexTensorInfos.imag]].map(N=>{let[w,E]=N,$={dataId:w.dataId,dtype:w.dtype,shape:c.shape},R={dataId:E.dataId,dtype:E.dtype,shape:l.shape},A=new Be(r,c.shape,l.shape);return u.runWebGLProgram(A,[$,R],te(w.dtype,E.dtype))}),b=Ve({inputs:{real:h,imag:x},backend:u});return u.disposeIntermediateTensorInfo(h),u.disposeIntermediateTensorInfo(x),b}let p=s||te(c.dtype,l.dtype);if((c.dtype==="string"||l.dtype==="string"||u.shouldExecuteOnCPU([c,l]))&&n!=null){let d=u.texData.get(c.dataId).values,g=u.texData.get(l.dataId).values,h=c.dtype==="string"?I.fromUint8ToStringArray(d):d,x=c.dtype==="string"?I.fromUint8ToStringArray(g):g,[b,N]=n(c.shape,l.shape,h,x,p),w=u.makeTensorInfo(N,p),E=u.texData.get(w.dataId);return E.values=b,w}let m=D().getBool("WEBGL_PACK_BINARY_OPERATIONS")&&t!=null,f;return m?f=new qe(t,c.shape,l.shape,e):f=new Be(r,c.shape,l.shape),u.runWebGLProgram(f,[c,l],p)}}function ao(r,t=!1){if(r==="linear")return t?VI:_I;if(r==="relu")return t?zI:OI;if(r==="elu")return t?MI:FI;if(r==="relu6")return t?WI:PI;if(r==="prelu")return t?Gh:Wh;if(r==="leakyrelu")return t?zh:Mh;if(r==="sigmoid")return t?GI:LI;throw new Error(`Activation ${r} has not been implemented for the WebGL backend.`)}var Ui=class{constructor(t,e,o,n=!1,s=!1,a=!1,i=null,c=!1,l=!1){this.variableNames=["matrixA","matrixB"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=o,this.enableShapeUniforms=At(this.outputShape.length);let u=n?t[1]:t[2],p=Math.ceil(u/2),m=n?"i * 2, rc.y":"rc.y, i * 2",f=s?"rc.z, i * 2":"i * 2, rc.z",d=n?["a.xxyy","a.zzww"]:["a.xxzz","a.yyww"],g=s?["b.xzxz","b.ywyw"]:["b.xyxy","b.zwzw"],h="",x="";i&&(c?h=`vec4 activation(vec4 a) {
          vec4 b = getPreluActivationWeightsAtOutCoords();
          ${i}
        }`:l?h=`vec4 activation(vec4 a) {
          vec4 b = getLeakyreluAlphaAtOutCoords();
          ${i}
        }`:h=`vec4 activation(vec4 x) {
          ${i}
        }`,x="result = activation(result);");let b=a?"result += getBiasAtOutCoords();":"";a&&this.variableNames.push("bias"),c&&this.variableNames.push("preluActivationWeights"),l&&this.variableNames.push("leakyreluAlpha");let N="rc.x",w="rc.x";t[0]<e[0]?N=`imod(rc.x, ${t[0]})`:e[0]<t[0]&&(w=`imod(rc.x, ${e[0]})`),this.userCode=`
      ${h}
      // Don't use uniform for sharedDimensionPacked for performance.
      const float sharedDimension = ${p}.0;

      vec4 dot2x2ARowBCol(ivec3 rc) {
        vec4 result = vec4(0);
        int batchA = ${N};
        int batchB = ${w};
        for (int i = 0; i < ${p}; i++) {
          vec4 a = getMatrixA(batchA, ${m});
          vec4 b = getMatrixB(batchB, ${f});

          // These swizzled products need to be separately added.
          // See: github.com/tensorflow/tfjs/issues/1735
          result += (${d[0]} * ${g[0]});
          result += (${d[1]} * ${g[1]});
        }
        return result;
      }

      void main() {
        ivec3 rc = getOutputCoords();
        vec4 result = dot2x2ARowBCol(rc);

        ${b}

        ${x}

        setOutput(result);
      }
    `}};var Uh={REAL:"return areal * breal - aimag * bimag;",IMAG:"return areal * bimag + aimag * breal;"},Xc=class{constructor(t,e,o){this.variableNames=["AReal","AImag","BReal","BImag"],this.outputShape=I.assertAndGetBroadcastShape(e,o),this.userCode=`
      float binaryOpComplex(
          float areal, float aimag, float breal, float bimag) {
        ${t}
      }

      void main() {
        float areal = getARealAtOutCoords();
        float aimag = getAImagAtOutCoords();
        float breal = getBRealAtOutCoords();
        float bimag = getBImagAtOutCoords();
        setOutput(binaryOpComplex(areal, aimag, breal, bimag));
      }
    `}};var jI="return a * b;";function Yc(r){let{inputs:t,backend:e}=r,{a:o,b:n}=t,s=I.upcastType(o.dtype,n.dtype);if(o.dtype==="complex64"){let i=e.texData.get(o.dataId),c=e.texData.get(n.dataId),l=new Xc(Uh.REAL,o.shape,n.shape),u=new Xc(Uh.IMAG,o.shape,n.shape),p=[{dataId:i.complexTensorInfos.real.dataId,dtype:i.complexTensorInfos.real.dtype,shape:o.shape},{dataId:i.complexTensorInfos.imag.dataId,dtype:i.complexTensorInfos.imag.dtype,shape:o.shape},{dataId:c.complexTensorInfos.real.dataId,dtype:c.complexTensorInfos.real.dtype,shape:n.shape},{dataId:c.complexTensorInfos.imag.dataId,dtype:c.complexTensorInfos.imag.dtype,shape:n.shape}],m=e.runWebGLProgram(l,p,"float32"),f=e.runWebGLProgram(u,p,"float32"),d=Ve({inputs:{real:m,imag:f},backend:e});return e.disposeIntermediateTensorInfo(m),e.disposeIntermediateTensorInfo(f),d}if(e.shouldExecuteOnCPU([o,n])){let i=e.texData.get(o.dataId),c=e.texData.get(n.dataId),[l,u]=sI(o.shape,n.shape,i.values,c.values,s),p=e.makeTensorInfo(u,s),m=e.texData.get(p.dataId);return m.values=l,p}let a;return D().getBool("WEBGL_PACK_BINARY_OPERATIONS")?a=new qe(jI,o.shape,n.shape):a=new Be(jI,o.shape,n.shape),e.runWebGLProgram(a,[o,n],s)}var XI={kernelName:Nn,backendName:"webgl",kernelFunc:Yc};function YI(r,t,e){let o=[Po(r.shape),...Lo(r.shape)],n={dtype:r.dtype,shape:o,dataId:r.dataId},s=[Po(t),...Lo(t)],a=new Wi(s,o),i=!0,c=[o],l=e.runWebGLProgram(a,[n],r.dtype,c,i);return{dataId:l.dataId,shape:t,dtype:l.dtype}}function K(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{shape:s}=o,a=e,i=y.sizeFromShape(n.shape),c=y.inferFromImplicitShape(s,i),l=y.sizeFromShape(c);y.assert(i===l,()=>`The new shape (${c}) has ${l} elements and the old shape (${n.shape}) has ${i} elements. The new shape and old shape must have the same number of elements.`);let u=a.texData.get(n.dataId);return u.isPacked&&!gs(n.shape,c)&&!(u.texture!==null&&gs(u.shape,c))?YI(n,c,a):(a.incRef(n.dataId),{dataId:n.dataId,shape:c,dtype:n.dtype})}var ZI={kernelName:Oa,backendName:"webgl",kernelFunc:K};var Zc=class{constructor(t,e){this.variableNames=["x"];let{windowSize:o,batchSize:n,inSize:s,outSize:a}=t;this.outputShape=[n,a];let i=Math.floor(o/4)*4,c=o%4,l="sumValue += dot(values, ones);";if(e!=null){let p=1/e;l=`sumValue += dot(values * ${y.isInt(p)?p.toPrecision(2):p}, ones);`}let u="";s%o>0&&(u=`
        if (inIdx < 0 || inIdx >= ${s}) {
          return 0.0;
        }
      `),this.userCode=`
      const vec4 ones = vec4(1.0, 1.0, 1.0, 1.0);

      float getValue(int batch, int inIdx) {
        ${u}
        return getX(batch, inIdx);
      }

      void main() {
        ivec2 coords = getOutputCoords();
        int batch = coords[0];
        int outIdx = coords[1];
        int inOffset = outIdx * ${o};

        float sumValue = 0.0;

        for (int i = 0; i < ${i}; i += 4) {
          int inIdx = inOffset + i;
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2),
            getValue(batch, inIdx + 3)
          );

          ${l}
        }

        int inIdx = inOffset + ${i};
        if (${c===1}) {
          vec4 values = vec4(getValue(batch, inIdx), 0.0, 0.0, 0.0);

          ${l}
        } else if (${c===2}) {
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1), 0.0, 0.0);

          ${l}
        } else if (${c===3}) {
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2), 0.0);

          ${l}
        }
        setOutput(sumValue);
      }
    `}};var Dp=class{constructor(t,e){this.variableNames=["x"];let{windowSize:o,batchSize:n,inSize:s,outSize:a}=t;this.outputShape=[n,a];let i="0.0",c="";e==="prod"?i="1.0":e==="min"?(i="1.0 / 1e-20",c="min"):e==="max"&&(i="-1.0 / 1e-20",c="max");let l=`${e}(${e}(${e}(minMaxValue[0], minMaxValue[1]), minMaxValue[2]), minMaxValue[3])`;e==="sum"?l="sumValue":e==="prod"?l="prodValue":e==="all"?l="allValue":e==="any"&&(l="anyValue");let u=Math.floor(o/4)*4,p=o%4,m=`
      if (${e==="sum"}) {
        sumValue += dot(values, ones);
      } else if (${e==="prod"}) {
        vec2 tmp = vec2(values[0], values[1]) * vec2(values[2], values[3]);
        prodValue *= tmp[0] * tmp[1];
      } else {
        minMaxValue = ${c}(values, minMaxValue);
        if (${e==="min"} || ${e==="max"}) {
          minMaxValue = ${c}(values, minMaxValue);
          bvec4 isNaN = isnan(values);
          if (isNaN.r || isNaN.g || isNaN.b || isNaN.a) {
            minMaxValue = vec4(NAN);
          }
        }
      }
    `,f="vec4";e==="all"?(i="1.0",m=`
        bool reducedAllValue = all(values);
        float floatedReducedAllValue = float(reducedAllValue);
        allValue = float(allValue >= 1.0 && floatedReducedAllValue >= 1.0);
      `,f="bvec4"):e==="any"&&(i="0.0",m=`
        bool reducedAnyValue = any(values);
        float floatedReducedAnyValue = float(reducedAnyValue);
        anyValue = float(anyValue >= 1.0 || floatedReducedAnyValue >= 1.0);
      `,f="bvec4");let d="";s%o>0&&(d=`
        if (inIdx < 0 || inIdx >= ${s}) {
          return initializationValue;
        }
      `),this.userCode=`
      const float initializationValue = ${i};
      const vec4 ones = vec4(1.0, 1.0, 1.0, 1.0);

      float getValue(int batch, int inIdx) {
        ${d}
        return getX(batch, inIdx);
      }

      void main() {
        ivec2 coords = getOutputCoords();
        int batch = coords[0];
        int outIdx = coords[1];
        int inOffset = outIdx * ${o};

        vec4 minMaxValue = vec4(${i});
        float prodValue = 1.0;
        float sumValue = 0.0;
        float allValue = 1.0;
        float anyValue = 0.0;

        for (int i = 0; i < ${u}; i += 4) {
          int inIdx = inOffset + i;
          ${f} values = ${f}(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2),
            getValue(batch, inIdx + 3)
          );

          ${m}
        }

        int inIdx = inOffset + ${u};
        if (${p===1}) {
          ${f} values = ${f}(
            getValue(batch, inIdx),
            initializationValue,
            initializationValue,
            initializationValue
          );

          ${m}
        } else if (${p===2}) {
          ${f} values = ${f}(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            initializationValue,
            initializationValue
          );

          ${m}
        } else if (${p===3}) {
          ${f} values = ${f}(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2),
            initializationValue
          );

          ${m}
        }
        setOutput(${l});
      }
    `}};function SV(r){let t=[];for(;t.length===0||t[t.length-1].outSize!==1;){let e=t.length?t[t.length-1].outSize:r[1],o=I.computeOptimalWindowSize(e);t.push({inSize:e,windowSize:o,outSize:Math.ceil(e/o)})}return t}function Xe(r,t,e,o){let n=SV(r.shape),s=r;for(let a=0;a<n.length;a++){let{inSize:i,windowSize:c,outSize:l}=n[a],u,p;e==="mean"?u=a===0?new Zc({windowSize:c,inSize:i,batchSize:r.shape[0],outSize:l},i):new Zc({windowSize:c,inSize:i,batchSize:r.shape[0],outSize:l}):u=new Dp({windowSize:c,inSize:i,batchSize:r.shape[0],outSize:l},e),p=s,s=o.runWebGLProgram(u,[s],t),p.dataId!==r.dataId&&o.disposeIntermediateTensorInfo(p)}return s}var _p=class{constructor(t,e){this.variableNames=["A"];let o=new Array(t.length);for(let a=0;a<o.length;a++)o[a]=t[e[a]];this.outputShape=o,this.rank=o.length;let n=mt(this.rank),s=wV(e);this.userCode=`
    void main() {
      ${n} resRC = getOutputCoords();
      setOutput(getA(${s}));
    }
    `}};function wV(r){let t=r.length;if(t>6)throw Error(`Transpose for rank ${t} is not yet supported`);let e=["resRC.x","resRC.y","resRC.z","resRC.w","resRC.u","resRC.v"],o=new Array(t);for(let n=0;n<r.length;n++)o[r[n]]=e[n];return o.join()}var Fp=class{constructor(t,e){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0;let o=new Array(t.length);for(let u=0;u<o.length;u++)o[u]=t[e[u]];if(this.outputShape=o,this.rank=o.length,this.rank>6)throw Error(`Packed transpose for rank ${this.rank} is not yet supported.`);let n=mt(this.rank),s=Bh("rc",this.rank),a=new Array(this.rank);for(let u=0;u<e.length;u++)a[e[u]]=s[u];let i=`vec2(${a.slice(-2).join()})`,c=`++${s[this.rank-1]} < ${o[this.rank-1]}`,l=`getChannel(getA(${a.join()}), ${i})`;this.userCode=`
    void main() {
      ${n} rc = getOutputCoords();
      vec4 result = vec4(0.);
      result[0] = ${l};
      if(${c}) {
        result[1] = ${l};
      }
      --${s[this.rank-1]};
      if(++${s[this.rank-2]} < ${o[this.rank-2]}) {
        result[2] = ${l};
        if(${c}) {
          result[3] = ${l};
        }
      }
      setOutput(result);
    }
    `}};function Bo(r,t,e){let o=D().getBool("WEBGL_PACK_ARRAY_OPERATIONS")?new Fp(r.shape,t):new _p(r.shape,t);return e.runWebGLProgram(o,[r],r.dtype)}function QI(r,t,e,o){let n=t,s=r.shape.length,a=y.parseAxisParam(n,r.shape),i=a,c=I.getAxesPermutation(i,s),l=c!=null,u=r;l&&(u=Bo(r,c,o),i=I.getInnerMostAxes(i.length,s)),I.assertAxesAreInnerMostDims("sum",i,s);let[p,m]=I.computeOutAndReduceShapes(u.shape,i),f=p;e&&(f=I.expandShapeToKeepDim(p,a));let d=y.sizeFromShape(m),h=y.sizeFromShape(r.shape)/d,x=K({inputs:{x:u},attrs:{shape:[h,d]},backend:o}),b=jn(r.dtype),N=Xe(x,b,"sum",o),w=K({inputs:{x:N},attrs:{shape:f},backend:o});return o.disposeIntermediateTensorInfo(x),o.disposeIntermediateTensorInfo(N),l&&o.disposeIntermediateTensorInfo(u),w}function Cs(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o;return QI(n,s,a,e)}var JI={kernelName:"Sum",backendName:"webgl",kernelFunc:Cs};function Pt(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{perm:s}=o,a=e,i=n.shape.length,c=new Array(i);for(let u=0;u<c.length;u++)c[u]=n.shape[s[u]];let l;if(a.shouldExecuteOnCPU([n])){let p=a.texData.get(n.dataId).values,m=bs(p,n.shape,n.dtype,s,c);l=a.makeTensorInfo(c,n.dtype);let f=a.texData.get(l.dataId);f.values=m}else l=Bo(n,s,a);return l}var tv={kernelName:bo,backendName:"webgl",kernelFunc:Pt};var Hh=1e3;function Ss({a:r,b:t,transposeA:e,transposeB:o,backend:n,bias:s=null,preluActivationWeights:a=null,leakyreluAlpha:i=0,activation:c=null}){let l=r.shape.length,u=t.shape.length,p=e?r.shape[l-2]:r.shape[l-1],m=o?t.shape[u-1]:t.shape[u-2],f=e?r.shape[l-1]:r.shape[l-2],d=o?t.shape[u-2]:t.shape[u-1],g=r.shape.slice(0,-2),h=t.shape.slice(0,-2),x=y.sizeFromShape(g),b=y.sizeFromShape(h),w=Or.assertAndGetBroadcastShape(r.shape.slice(0,-2),t.shape.slice(0,-2)).concat([f,d]);y.assert(p===m,()=>`Error in matMul: inner shapes (${p}) and (${m}) of Tensors with shapes ${r.shape} and ${t.shape} and transposeA=${e} and transposeB=${o} must match.`);let E=e?[x,p,f]:[x,f,p],$=o?[b,d,m]:[b,m,d],R=K({inputs:{x:r},backend:n,attrs:{shape:E}}),A=K({inputs:{x:t},backend:n,attrs:{shape:$}}),_=[R,A],F=Math.max(x,b),O=e?R.shape[1]:R.shape[2],L=s!=null,B=a!=null,M=c==="leakyrelu",V=c!=null?ao(c,!0):null,G=L||B||M||V!=null,U;if((f===1||d===1)&&O>Hh&&G===!1){let H=R,j=A;e&&(H=Pt({inputs:{x:R},backend:n,attrs:{perm:[0,2,1]}}),_.push(H)),o&&(j=Pt({inputs:{x:A},backend:n,attrs:{perm:[0,2,1]}}),_.push(j));let X=d!==1,Q=d===1,Y=H;X&&(Y=K({inputs:{x:H},backend:n,attrs:{shape:[F,O,1]}}),_.push(Y));let tt=d===1?2:1,Z=j;Q&&(Z=K({inputs:{x:j},backend:n,attrs:{shape:[F,1,O]}}),_.push(Z));let ot=Yc({inputs:{a:Y,b:Z},backend:n});U=Cs({inputs:{x:ot},backend:n,attrs:{axis:tt,keepDims:!0}}),_.push(ot)}else{let H=te(r.dtype,t.dtype),j=new Ui(E,$,[F,f,d],e,o,L,V,B,M),X=[R,A];if(s!=null&&X.push(s),B&&X.push(a),M){let Q=n.makeTensorInfo([],"float32",y.createScalarValue(i,"float32"));X.push(Q),_.push(Q)}U=n.runWebGLProgram(j,X,H)}let z=K({inputs:{x:U},backend:n,attrs:{shape:w}});_.push(U);for(let H of _)n.disposeIntermediateTensorInfo(H);return z}function NV(r){let{inputs:t,backend:e,attrs:o}=r,{a:n,b:s,bias:a,preluActivationWeights:i}=t,{transposeA:c,transposeB:l,activation:u,leakyreluAlpha:p}=o;return Ss({a:n,b:s,transposeA:c,transposeB:l,backend:e,bias:a,preluActivationWeights:i,leakyreluAlpha:p,activation:u})}var ev={kernelName:Mn,backendName:"webgl",kernelFunc:NV};var rv="return abs(x);";function TV(r){let{inputs:t,backend:e}=r,{x:o}=t;if(e.shouldExecuteOnCPU([o])&&o.dtype!=="complex64"){let s=e.texData.get(o.dataId),a=vp(s.values);return e.makeTensorInfo(o.shape,o.dtype,a)}let n;return D().getBool("WEBGL_PACK_UNARY_OPERATIONS")?n=new Le(o.shape,rv):n=new de(o.shape,rv),e.runWebGLProgram(n,[o],o.dtype)}var ov={kernelName:"Abs",backendName:"webgl",kernelFunc:TV};var IV=oe+`
  if (abs(x) > 1.) {
    return NAN;
  }
  return acos(x);
`,vV=nt({opSnippet:IV}),nv={kernelName:qo,backendName:"webgl",kernelFunc:vV};var kV=oe+`
  if (x < 1.0) return NAN;
return log(x + sqrt(x * x - 1.0));`,EV=nt({opSnippet:kV}),sv={kernelName:jo,backendName:"webgl",kernelFunc:EV};var av="return a + b;",$V=Rt({opSnippet:av,packedOpSnippet:av,supportsComplex:!0,cpuKernelImpl:BT}),iv={kernelName:"Add",backendName:"webgl",kernelFunc:$V};var Op=class{constructor(t,e){this.outputShape=[],this.outputShape=t,this.variableNames=e.map((s,a)=>`T${a}`);let o=[];this.variableNames.forEach(s=>{o.push(`float v${s} = get${s}AtOutCoords();`)});let n=this.variableNames.map(s=>`v${s}`).join(" + ");this.userCode=`
      void main() {
        ${o.join(`
        `)}

        float result = ${n};
        setOutput(result);
      }
    `}};var Pp=class{constructor(t,e){this.outputShape=[],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=t,this.variableNames=e.map((s,a)=>`T${a}`);let o=[];this.variableNames.forEach(s=>{o.push(`vec4 v${s} = get${s}AtOutCoords();`)});let n=this.variableNames.map(s=>`v${s}`).join(" + ");this.userCode=`
      void main() {
        ${o.join(`
        `)}

        vec4 result = ${n};
        setOutput(result);
      }
    `}};function Lp(r){let{inputs:t,backend:e}=r,o=t;if(o.length===1)return Yt({inputs:{x:o[0]},backend:e});if(o.length>D().getNumber("WEBGL_MAX_TEXTURES_IN_SHADER")){let c=Math.floor(o.length/2),l=Lp({inputs:o.slice(0,c),backend:e}),u=Lp({inputs:o.slice(c),backend:e});return Lp({inputs:[l,u],backend:e})}let n=o.map(c=>c.dtype).reduce((c,l)=>te(c,l)),s=o.map(c=>c.shape),i=D().getBool("WEBGL_PACK")?new Pp(o[0].shape,s):new Op(o[0].shape,s);return e.runWebGLProgram(i,o,n)}var cv={kernelName:As,backendName:"webgl",kernelFunc:Lp};function RV(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o,i=n.shape.length,c=y.parseAxisParam(s,n.shape),l=c,u=I.getAxesPermutation(l,i),p=n;u!=null&&(p=Pt({inputs:{x:n},backend:e,attrs:{perm:u}}),l=I.getInnerMostAxes(l.length,i)),I.assertAxesAreInnerMostDims("all",l,i);let[m,f]=I.computeOutAndReduceShapes(p.shape,l),d=y.sizeFromShape(f),g=K({inputs:{x:p},backend:e,attrs:{shape:[-1,d]}}),h=Xe(g,g.dtype,"all",e),x;if(a){let b=I.expandShapeToKeepDim(m,c);x=K({inputs:{x:h},backend:e,attrs:{shape:b}})}else x=K({inputs:{x:h},backend:e,attrs:{shape:m}});return e.disposeIntermediateTensorInfo(g),e.disposeIntermediateTensorInfo(h),u!=null&&e.disposeIntermediateTensorInfo(p),x}var lv={kernelName:"All",backendName:"webgl",kernelFunc:RV};function AV(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o,i=n.shape.length,c=y.parseAxisParam(s,n.shape),l=c,u=I.getAxesPermutation(l,i),p=n;u!=null&&(p=Pt({inputs:{x:n},backend:e,attrs:{perm:u}}),l=I.getInnerMostAxes(l.length,i)),I.assertAxesAreInnerMostDims("any",l,i);let[m,f]=I.computeOutAndReduceShapes(p.shape,l),d=y.sizeFromShape(f),g=K({inputs:{x:p},backend:e,attrs:{shape:[-1,d]}}),h=Xe(g,g.dtype,"any",e),x;if(a){let b=I.expandShapeToKeepDim(m,c);x=K({inputs:{x:h},backend:e,attrs:{shape:b}})}else x=K({inputs:{x:h},backend:e,attrs:{shape:m}});return e.disposeIntermediateTensorInfo(g),e.disposeIntermediateTensorInfo(h),u!=null&&e.disposeIntermediateTensorInfo(p),x}var uv={kernelName:"Any",backendName:"webgl",kernelFunc:AV};var Bp=class{constructor(t,e,o){this.variableNames=["A"];let{windowSize:n,batchSize:s,outSize:a}=t;o||this.variableNames.push("bestIndicesA"),this.outputShape=[s,a];let i=e==="max"?">":"<",c=o?"inOffset + i;":"round(getBestIndicesA(batch, inOffset + i));";this.userCode=`
      void main() {
        ivec2 coords = getOutputCoords();
        int batch = coords[0];
        int outIdx = coords[1];
        int inOffset = outIdx * ${n};

        int bestIndex = inOffset;
        float bestValue = getA(batch, bestIndex);

        for (int i = 0; i < ${n}; i++) {
          int inIdx = ${c};
          float candidate = getA(batch, inIdx);
          if (candidate ${i} bestValue) {
            bestValue = candidate;
            bestIndex = inIdx;
          }
        }
        setOutput(float(bestIndex));
      }
    `}};var Vp=class{constructor(t,e,o,n){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,y.assert(t.length>2,()=>`Packed arg${o.charAt(0).toUpperCase()+o.slice(1)} supports only inputs with rank above 2.`);let s=t[t.length-1],a=Math.ceil(s/e);this.outputShape=t.slice(0,-1),a>1&&this.outputShape.push(a),n||this.variableNames.push("bestIndicesA");let i=this.outputShape,c=i.length,l=mt(c),u=Xt("coords",c),p,m;if(a===1){m=c+1;let A=mt(m);p=`
        ${A} sourceLocR = ${A}(${u.join()}, 0);
        ++${u[c-1]};
        ${A} sourceLocG = ${A}(${u.join()}, 0);
        ++${u[c-2]};
        ${A} sourceLocA = ${A}(${u.join()}, 0);
        --${u[c-1]};
        ${A} sourceLocB = ${A}(${u.join()}, 0);
        --${u[c-2]};`}else m=c,p=`
        ${l} sourceLocR = coords;
        ++${u[c-1]};
        ${l} sourceLocG = coords;
        ++${u[c-2]};
        ${l} sourceLocA = coords;
        --${u[c-1]};
        ${l} sourceLocB = coords;
        --${u[c-2]};`;let f=["x","y","z","w","u","v"].slice(0,m),d="."+f[m-1],g=f.map(A=>"int "+A),h=Xt("sourceLocR",m-1).concat("inIdx.r"),x=Xt("sourceLocG",m-1).concat("inIdx.g"),b=Xt("sourceLocB",m-1).concat("inIdx.b"),N=Xt("sourceLocA",m-1).concat("inIdx.a"),w=o==="max"?"greaterThan":"lessThan",E=n?"":`
          inIdx = round(vec4(getBestIndicesAChannel(${h.join()}),
                             getBestIndicesAChannel(${x.join()}),
                             getBestIndicesAChannel(${b.join()}),
                             getBestIndicesAChannel(${N.join()})));`,$=`vec4(
            getAChannel(${h.join()}),
            hasNextCol ? getAChannel(${x.join()}) : 0.,
            hasNextRow ? getAChannel(${b.join()}) : 0.,
            hasNextRow && hasNextCol ? getAChannel(${N.join()}) : 0.)`,R=n?"":`
      float getBestIndicesAChannel(${g.join()}) {
        return getChannel(getBestIndicesA(${f.join()}),
                                          vec2(${f.slice(-2).join()}));
      }`;this.userCode=`
      float getAChannel(${g.join()}) {
        return getChannel(getA(${f.join()}),
                               vec2(${f.slice(-2).join()}));
      }
      ${R}
      void main() {
        ${l} coords = getOutputCoords();
        bool hasNextCol = ${u[c-1]} < ${i[c-1]-1};
        bool hasNextRow = ${u[c-2]} < ${i[c-2]-1};
        ${p}
        ivec4 srcIdx = ivec4(sourceLocR${d}, sourceLocG${d},
          sourceLocB${d}, sourceLocA${d}) * ${e};
        ivec4 inIdx = srcIdx;
        vec4 bestIndex = vec4(inIdx);
        vec4 bestValue = ${$};

        for (int i = 0; i < ${e}; i++) {
          inIdx = srcIdx;
          ${E}
          vec4 candidate = ${$};
          bvec4 nan = isnan(candidate);
          bvec4 replace = bvec4(
            vec4(${w}(candidate, bestValue)) * (vec4(1.0) - vec4(nan)));

          bestValue = vec4(replace.x  ? candidate.x : bestValue.x,
                           replace.y  ? candidate.y : bestValue.y,
                           replace.z  ? candidate.z : bestValue.z,
                           replace.w  ? candidate.w : bestValue.w);
          bestIndex = mix(bestIndex, vec4(inIdx), vec4(replace));
          srcIdx++;
        }
        setOutput(bestIndex);
      }
    `}};function pv(r,t,e,o=null){let n=t.shape[0],s=t.shape[1];o!=null&&(n=o.shape[0],s=o.shape[1]);let a=I.computeOptimalWindowSize(s),i={windowSize:a,inSize:s,batchSize:n,outSize:Math.ceil(s/a)},c=new Bp(i,e,o==null),l=[t];o!=null&&l.push(o);let u=r.runWebGLProgram(c,l,"int32");if(u.shape[1]===1)return u;let p=pv(r,t,e,u);return r.disposeIntermediateTensorInfo(u),p}function mv(r,t,e,o=null){let n=o!=null?o.shape:t.shape,s=n[n.length-1],a=I.computeOptimalWindowSize(s),i=new Vp(n,a,e,o==null),c=o==null?[t]:[t,o],l=r.runWebGLProgram(i,c,"int32");if(l.shape.length===t.shape.length){let u=mv(r,t,e,l);return r.disposeIntermediateTensorInfo(l),u}return l}function Mp(r,t,e,o){let n=[e];if(I.assertAxesAreInnerMostDims("arg"+o.charAt(0).toUpperCase()+o.slice(1),n,t.shape.length),!D().getBool("WEBGL_PACK_REDUCE")||t.shape.length<=2){let s=[],a=r.texData.get(t.dataId),i=a!==null&&a.isPacked,c=t;i&&(c=r.unpackTensor(t),s.push(c));let[l,u]=I.computeOutAndReduceShapes(c.shape,n),p=y.sizeFromShape(u),m=K({inputs:{x:c},backend:r,attrs:{shape:[-1,p]}});s.push(m);let f=pv(r,m,o);s.push(f);let d=K({inputs:{x:f},backend:r,attrs:{shape:l}});return s.forEach(g=>r.disposeIntermediateTensorInfo(g)),d}return mv(r,t,o)}function DV(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s}=o,a=y.parseAxisParam(s,n.shape),i=I.getAxesPermutation(a,n.shape.length),c=n,l=[];i!=null&&(c=Pt({inputs:{x:n},backend:e,attrs:{perm:i}}),l.push(c),a=I.getInnerMostAxes(a.length,c.shape.length)),I.assertAxesAreInnerMostDims("argMax",[a[0]],c.shape.length);let u=Mp(e,c,a[0],"max");return l.forEach(p=>e.disposeIntermediateTensorInfo(p)),u}var fv={kernelName:Ds,backendName:"webgl",kernelFunc:DV};function _V(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s}=o,a=y.parseAxisParam(s,n.shape),i=I.getAxesPermutation(a,n.shape.length),c=n,l=[];i!=null&&(c=Pt({inputs:{x:n},backend:e,attrs:{perm:i}}),l.push(c),a=I.getInnerMostAxes(a.length,c.shape.length)),I.assertAxesAreInnerMostDims("argMin",[a[0]],c.shape.length);let u=Mp(e,c,a[0],"min");return l.forEach(p=>e.disposeIntermediateTensorInfo(p)),u}var dv={kernelName:_s,backendName:"webgl",kernelFunc:_V};var FV=oe+`
  if (abs(x) > 1.) {
    return NAN;
  }
  return asin(x);
`,OV=nt({opSnippet:FV}),hv={kernelName:Xo,backendName:"webgl",kernelFunc:OV};var PV=oe+"return log(x + sqrt(x * x + 1.0));",LV=nt({opSnippet:PV}),gv={kernelName:Yo,backendName:"webgl",kernelFunc:LV};var BV=oe+`
  return atan(x);
`,VV=nt({opSnippet:BV}),xv={kernelName:Zo,backendName:"webgl",kernelFunc:VV};var MV=Gi+`
  return atan(a, b);
`,zV=`
  vec4 result = atan(a, b);
  bvec4 isNaNA = isnan(a);
  bvec4 isNaNB = isnan(b);
  bvec4 isNaN = bvec4(isNaNA.x || isNaNB.x, isNaNA.y || isNaNB.y, isNaNA.z || isNaNB.z, isNaNA.w || isNaNB.w);
  `+je+`
  return result;
`,WV=Rt({opSnippet:MV,packedOpSnippet:zV}),yv={kernelName:Jo,backendName:"webgl",kernelFunc:WV};var GV=oe+`
  if ((x < -1.0) || (x > 1.0)) return NAN;
return (log(1.0 + x) - log(1.0 - x)) / 2.0;`,UV=nt({opSnippet:GV}),bv={kernelName:Qo,backendName:"webgl",kernelFunc:UV};var Nr=class{constructor(t,e,o,n=!1,s=!1){if(this.variableNames=["x"],e==="avg"&&o)throw new Error("Cannot compute positions for average pool.");let a=t.filterWidth,i=t.strideHeight,c=t.strideWidth,l=t.dilationHeight,u=t.dilationWidth,p=t.effectiveFilterHeight,m=t.effectiveFilterWidth,f=t.padInfo.top,d=t.padInfo.left;this.outputShape=t.outShape;let g=e==="avg",h=`((batch  * ${t.inHeight} + xR) * ${t.inWidth} + xC) * ${t.inChannels} + d`,x=`(xR * ${t.inWidth} + xC) * ${t.inChannels} + d`,b="0.0";if(g||(b="-1.0 / 1e-20"),o){this.userCode=`
        const ivec2 strides = ivec2(${i}, ${c});
        const ivec2 pads = ivec2(${f}, ${d});

        void main() {
          ivec4 coords = getOutputCoords();
          int batch = coords[0];
          int d = coords[3];

          ivec2 xRCCorner = coords.yz * strides - pads;
          int xRCorner = xRCCorner.x;
          int xCCorner = xRCCorner.y;

          // max/min x(?, ?, d) to get y(yR, yC, d).
          // ? = to be determined
          float minMaxValue = 0.0;
          float minMaxValueFound = 0.0;
          int minMaxPosition = 0;
          float avgValue = 0.0;

          for (int wR = 0; wR < ${p};
              wR += ${l}) {
            int xR = xRCorner + wR;

            if (xR < 0 || xR >= ${t.inHeight}) {
              continue;
            }

            for (int wC = 0; wC < ${m};
                wC += ${u}) {
              int xC = xCCorner + wC;

              if (xC < 0 || xC >= ${t.inWidth}) {
                continue;
              }

              float value = getX(batch, xR, xC, d);

              // If a min / max value has already been found, use it. If not,
              // use the current value.
              float currMinMaxValue = mix(
                  value, minMaxValue, minMaxValueFound);
              if (value >= currMinMaxValue) {
                minMaxValue = value;
                minMaxValueFound = 1.0;
                minMaxPosition = ${n?s?h:x:`wR * ${m} + wC`};
              }
            }
          }
          setOutput(float(minMaxPosition));
        }
      `;return}let N="max",w=`${e}(${e}(${e}(minMaxValue[0], minMaxValue[1]), minMaxValue[2]), minMaxValue[3])`;e==="avg"&&(w="avgValue / max(count, 1.0)");let E=Math.floor(a/4)*4,$=a%4,R=`
      if (${g}) {
        avgValue += dot(values, ones);
      } else {
        minMaxValue = ${N}(values, minMaxValue);
      }
    `;this.userCode=`
      const ivec2 strides = ivec2(${i}, ${c});
      const ivec2 pads = ivec2(${f}, ${d});
      const float initializationValue = ${b};
      const vec4 ones = vec4(1.0, 1.0, 1.0, 1.0);

      float count = 0.0;

      float getValue(int batch, int xR, int xC, int d) {
        if (xC < 0 || xC >= ${t.inWidth}) {
          return initializationValue;
        }
        count += 1.0;
        return getX(batch, xR, xC, d);
      }

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords[0];
        int d = coords[3];

        ivec2 xRCCorner = coords.yz * strides - pads;
        int xRCorner = xRCCorner.x;
        int xCCorner = xRCCorner.y;

        // max/min x(?, ?, d) to get y(yR, yC, d).
        // ? = to be determined
        vec4 minMaxValue = vec4(${b});
        float avgValue = 0.0;
        count = 0.0;

        for (int wR = 0; wR < ${p};
            wR += ${l}) {
          int xR = xRCorner + wR;

          if (xR < 0 || xR >= ${t.inHeight}) {
            continue;
          }

          for (int wC = 0; wC < ${E}; wC += 4) {
            int xC = xCCorner + wC * ${u};

            vec4 values = vec4(
              getValue(batch, xR, xC, d),
              getValue(batch, xR, xC + ${u}, d),
              getValue(batch, xR, xC + 2 * ${u}, d),
              getValue(batch, xR, xC + 3 * ${u}, d)
            );

            ${R}
          }

          int xC = xCCorner + ${E};
          if (${$===1}) {
            vec4 values = vec4(
              getValue(batch, xR, xC, d),
              initializationValue,
              initializationValue,
              initializationValue
            );

            ${R}
          } else if (${$===2}) {
            vec4 values = vec4(
              getValue(batch, xR, xC, d),
              getValue(batch, xR, xC + ${u}, d),
              initializationValue,
              initializationValue
            );

            ${R}
          } else if (${$===3}) {
            vec4 values = vec4(
              getValue(batch, xR, xC, d),
              getValue(batch, xR, xC + ${u}, d),
              getValue(batch, xR, xC + 2 * ${u}, d),
              initializationValue
            );

            ${R}
          }
        }
        setOutput(${w});
      }
    `}},Vo=class{constructor(t,e,o,n=!1,s=!1){if(this.variableNames=["x"],e==="avg"&&o)throw new Error("Cannot compute positions for average pool.");let a=t.filterWidth,i=t.strideDepth,c=t.strideHeight,l=t.strideWidth,u=t.dilationDepth,p=t.dilationHeight,m=t.dilationWidth,f=t.effectiveFilterDepth,d=t.effectiveFilterHeight,g=t.effectiveFilterWidth,h=t.padInfo.front,x=t.padInfo.top,b=t.padInfo.left;this.outputShape=t.outShape;let N=e==="avg",w="0.0";if(N||(w="-1.0 / 1e-20"),o){this.userCode=`
        const ivec3 strides =
            ivec3(${i}, ${c}, ${l});
        const ivec3 pads = ivec3(${h}, ${x}, ${b});

        void main() {
          ivec5 coords = getOutputCoords();
          int batch = coords.x;
          int ch = coords.u;

          ivec3 xCorner = ivec3(coords.y, coords.z, coords.w) * strides - pads;
          int xDCorner = xCorner.x;
          int xRCorner = xCorner.y;
          int xCCorner = xCorner.z;

          // max/min x(?, ?, ?, ch) to get y(yD, yR, yC, ch).
          // ? = to be determined
          float minMaxValue = 0.0;
          float minMaxValueFound = 0.0;
          int minMaxPosition = 0;

          for (int wD = 0; wD < ${f};
              wD += ${u}) {
            int xD = xDCorner + wD;

            if (xD < 0 || xD >= ${t.inDepth}) {
              continue;
            }

            for (int wR = 0; wR < ${d};
                wR += ${p}) {
              int xR = xRCorner + wR;

              if (xR < 0 || xR >= ${t.inHeight}) {
                continue;
              }

              for (int wC = 0; wC < ${g};
                  wC += ${m}) {
                int xC = xCCorner + wC;

                if (xC < 0 || xC >= ${t.inWidth}) {
                  continue;
                }

                float value = getX(batch, xD, xR, xC, ch);

                // If a min / max value has already been found, use it. If not,
                // use the current value.
                float currMinMaxValue = mix(
                    value, minMaxValue, minMaxValueFound);
                if (value >= currMinMaxValue) {
                  minMaxValue = value;
                  minMaxValueFound = 1.0;
                  minMaxPosition = ${n?s?`(((batch * ${t.inDepth} + xD) * ${t.inHeight} + xR) * ${t.inWidth} + xC) * ${t.inChannels} + ch`:`((xD * ${t.inHeight} + xR) * ${t.inWidth} + xC) * ${t.inChannels} + ch`:`wD * ${d} * ${g} +
                      wR * ${g} + wC`};
                }
              }
            }
          }
          setOutput(float(minMaxPosition));
        }
      `;return}let E="max",$=`${e}(${e}(${e}(minMaxValue[0], minMaxValue[1]), minMaxValue[2]), minMaxValue[3])`;e==="avg"&&($="avgValue / max(count, 1.0)");let R=Math.floor(a/4)*4,A=a%4,_=`
      if (${N}) {
        avgValue += dot(values, ones);
      } else {
        minMaxValue = ${E}(values, minMaxValue);
      }
    `;this.userCode=`
      const ivec3 strides =
        ivec3(${i}, ${c}, ${l});
      const ivec3 pads = ivec3(${h}, ${x}, ${b});
      const float initializationValue = ${w};
      const vec4 ones = vec4(1.0, 1.0, 1.0, 1.0);

      float count = 0.0;

      float getValue(int batch, int xD, int xR, int xC, int ch) {
        if (xC < 0 || xC >= ${t.inWidth}) {
          return initializationValue;
        }
        count += 1.0;
        return getX(batch, xD, xR, xC, ch);
      }

      void main() {
        ivec5 coords = getOutputCoords();
        int batch = coords.x;
        int ch = coords.u;

        ivec3 xCorner = ivec3(coords.y, coords.z, coords.w) * strides - pads;
        int xDCorner = xCorner.x;
        int xRCorner = xCorner.y;
        int xCCorner = xCorner.z;

        // max/min x(?, ?, ?, d) to get y(yD, yR, yC, ch).
        // ? = to be determined
        vec4 minMaxValue = vec4(${w});
        float avgValue = 0.0;
        count = 0.0;

        for (int wD = 0; wD < ${f};
            wD += ${u}) {
          int xD = xDCorner + wD;

          if (xD < 0 || xD >= ${t.inDepth}) {
            continue;
          }

          for (int wR = 0; wR < ${d};
            wR += ${p}) {
            int xR = xRCorner + wR;

            if (xR < 0 || xR >= ${t.inHeight}) {
              continue;
            }

            for (int wC = 0; wC < ${R}; wC += 4) {
              int xC = xCCorner + wC * ${m};

              vec4 values = vec4(
                getValue(batch, xD, xR, xC, ch),
                getValue(batch, xD, xR, xC + ${m}, ch),
                getValue(batch, xD, xR, xC + 2 * ${m}, ch),
                getValue(batch, xD, xR, xC + 3 * ${m}, ch)
              );

              ${_}
            }

            int xC = xCCorner + ${R};
            if (${A===1}) {
              vec4 values = vec4(
                getValue(batch, xD, xR, xC, ch),
                initializationValue,
                initializationValue,
                initializationValue
              );

              ${_}
            } else if (${A===2}) {
              vec4 values = vec4(
                getValue(batch, xD, xR, xC, ch),
                getValue(batch, xD, xR, xC + ${m}, ch),
                initializationValue,
                initializationValue
              );

              ${_}
            } else if (${A===3}) {
              vec4 values = vec4(
                getValue(batch, xD, xR, xC, ch),
                getValue(batch, xD, xR, xC + ${m}, ch),
                getValue(batch, xD, xR, xC + 2 * ${m}, ch),
                initializationValue
              );

              ${_}
            }
          }
        }
        setOutput(${$});
      }
    `}};function HV(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t;Gr(n,"avgPool");let{filterSize:s,strides:a,pad:i,dimRoundingMode:c}=o,l=1;y.assert(I.eitherStridesOrDilationsAreOne(a,l),()=>`Error in avgPool: Either strides or dilations must be 1. Got strides ${a} and dilations '${l}'`);let u=I.computePool2DInfo(n.shape,s,a,l,i,c);if(u.filterWidth===1&&u.filterHeight===1&&y.arraysEqual(u.inShape,u.outShape))return Yt({inputs:{x:n},backend:e});let p=new Nr(u,"avg",!1);return e.runWebGLProgram(p,[n],"float32")}var Cv={kernelName:Fs,backendName:"webgl",kernelFunc:HV};function KV(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{filterSize:s,strides:a,pad:i,dimRoundingMode:c,dataFormat:l}=o,u=[1,1,1],p=I.computePool3DInfo(n.shape,s,a,u,i,c,l),m=new Vo(p,"avg",!1);return e.runWebGLProgram(m,[n],"float32")}var Sv={kernelName:Os,backendName:"webgl",kernelFunc:KV};var zp=class{constructor(t){this.variableNames=["dy"],this.outputShape=t.inShape;let e=t.filterHeight,o=t.filterWidth,n=t.strideHeight,s=t.strideWidth,a=t.dilationHeight,i=t.dilationWidth,c=t.effectiveFilterHeight,l=t.effectiveFilterWidth,u=c-1-t.padInfo.top,p=l-1-t.padInfo.left,m=1/(e*o);this.userCode=`
      const ivec2 pads = ivec2(${u}, ${p});
      const float avgMultiplier = float(${m});

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];

        ivec2 dyRCCorner = coords.yz - pads;
        int dyRCorner = dyRCCorner.x;
        int dyCCorner = dyRCCorner.y;

        // Convolve dy(?, ?, d) with pos mask(:, :, d) to get dx(xR, xC, d).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;
        for (int wR = 0; wR < ${c};
            wR += ${a}) {
          float dyR = float(dyRCorner + wR) / ${n}.0;

          if (dyR < 0.0 || dyR >= ${t.outHeight}.0 || fract(dyR) > 0.0) {
            continue;
          }
          int idyR = int(dyR);

          for (int wC = 0; wC < ${l};
            wC+= ${i}) {
            float dyC = float(dyCCorner + wC) / ${s}.0;

            if (dyC < 0.0 || dyC >= ${t.outWidth}.0 ||
                fract(dyC) > 0.0) {
              continue;
            }
            int idyC = int(dyC);

            float dyValue = getDy(b, idyR, idyC, d);

            dotProd += dyValue * avgMultiplier;
          }
        }
        setOutput(dotProd);
      }
    `}},Wp=class{constructor(t){this.variableNames=["dy"],this.outputShape=t.inShape;let e=t.filterDepth,o=t.filterHeight,n=t.filterWidth,s=t.strideDepth,a=t.strideHeight,i=t.strideWidth,c=t.dilationDepth,l=t.dilationHeight,u=t.dilationWidth,p=t.effectiveFilterDepth,m=t.effectiveFilterHeight,f=t.effectiveFilterWidth,d=p-1-t.padInfo.front,g=m-1-t.padInfo.top,h=f-1-t.padInfo.left,x=1/(e*o*n);this.userCode=`
      const ivec3 pads = ivec3(${d}, ${g}, ${h});
      const float avgMultiplier = float(${x});

      void main() {
        ivec5 coords = getOutputCoords();
        int batch = coords.x;
        int ch = coords.u;

        ivec3 dyCorner = ivec3(coords.y, coords.z, coords.w) - pads;
        int dyDCorner = dyCorner.x;
        int dyRCorner = dyCorner.y;
        int dyCCorner = dyCorner.z;

        // Convolve dy(?, ?, ?, d) with pos mask(:, :, :, ch) to get
        // dx(xD, xR, xC, ch).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;

        for (int wD = 0; wD < ${p};
            wD += ${c}) {
          float dyD = float(dyDCorner + wD) / ${s}.0;

          if (dyD < 0.0 || dyD >= ${t.outDepth}.0 || fract(dyD) > 0.0) {
            continue;
          }
          int idyD = int(dyD);

          for (int wR = 0; wR < ${m};
              wR += ${l}) {
            float dyR = float(dyRCorner + wR) / ${a}.0;

            if (dyR < 0.0 || dyR >= ${t.outHeight}.0 ||
                fract(dyR) > 0.0) {
              continue;
            }
            int idyR = int(dyR);

            for (int wC = 0; wC < ${f};
                wC += ${u}) {
              float dyC = float(dyCCorner + wC) / ${i}.0;

              if (dyC < 0.0 || dyC >= ${t.outWidth}.0 ||
                  fract(dyC) > 0.0) {
                continue;
              }
              int idyC = int(dyC);

              float dyValue = getDy(batch, idyD, idyR, idyC, ch);

              dotProd += dyValue * avgMultiplier;
            }
          }
        }
        setOutput(dotProd);
      }
    `}};function qV(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,input:s}=t,a=s,{filterSize:i,strides:c,pad:l,dimRoundingMode:u}=o,p=[1,1,1],m=I.computePool3DInfo(a.shape,i,c,p,l,u),f=new Wp(m);return e.runWebGLProgram(f,[n],a.dtype)}var wv={kernelName:ll,backendName:"webgl",kernelFunc:qV};function jV(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,input:s}=t,a=s;Gr([n,s],"avgPoolGrad");let{filterSize:i,strides:c,pad:l}=o,u=I.computePool2DInfo(a.shape,i,c,1,l),p=new zp(u);return e.runWebGLProgram(p,[n],a.dtype)}var Nv={kernelName:cl,backendName:"webgl",kernelFunc:jV};function XV(r){let{inputs:t,backend:e,attrs:o}=r,{a:n,b:s}=t,{transposeA:a,transposeB:i}=o;return Ss({a:n,b:s,transposeA:a,transposeB:i,backend:e})}var Tv={kernelName:Ps,backendName:"webgl",kernelFunc:XV};var Gp=class{constructor(t,e,o,n,s,a){this.outputShape=[],this.variableNames=["x","mean","variance"],I.assertAndGetBroadcastShape(t,e),I.assertAndGetBroadcastShape(t,o);let i="0.0";n!=null&&(I.assertAndGetBroadcastShape(t,n),this.variableNames.push("offset"),i="getOffsetAtOutCoords()");let c="1.0";s!=null&&(I.assertAndGetBroadcastShape(t,s),this.variableNames.push("scale"),c="getScaleAtOutCoords()"),this.outputShape=t,this.userCode=`
      void main() {
        float x = getXAtOutCoords();
        float mean = getMeanAtOutCoords();
        float variance = getVarianceAtOutCoords();
        float offset = ${i};
        float scale = ${c};
        float inv = scale * inversesqrt(variance + float(${a}));
        setOutput(dot(vec3(x, -mean, offset), vec3(inv, inv, 1)));
      }
    `}};var Up=class{constructor(t,e,o,n,s,a){this.packedInputs=!0,this.packedOutput=!0,this.variableNames=["x","mean","variance"],I.assertAndGetBroadcastShape(t,e),I.assertAndGetBroadcastShape(t,o);let i="vec4(0.0)";n!=null&&(I.assertAndGetBroadcastShape(t,n),this.variableNames.push("offset"),i="getOffsetAtOutCoords()");let c="vec4(1.0)";s!=null&&(I.assertAndGetBroadcastShape(t,s),this.variableNames.push("scale"),c="getScaleAtOutCoords()"),this.outputShape=t,this.userCode=`
      void main() {
        vec4 offset = ${i};
        vec4 scale = ${c};

        vec4 x = getXAtOutCoords();
        vec4 mean = getMeanAtOutCoords();
        vec4 variance = getVarianceAtOutCoords();

        vec4 inv = scale * inversesqrt(variance + vec4(${a}));

        setOutput((x - mean) * inv + offset);
      }
    `}};var YV=({inputs:r,backend:t,attrs:e})=>{let{x:o,mean:n,variance:s,offset:a,scale:i}=r;y.assert(n.shape.length===s.shape.length,()=>"Batch normalization gradient requires mean and variance to have equal ranks."),y.assert(a==null||n.shape.length===a.shape.length,()=>"Batch normalization gradient requires mean and offset to have equal ranks."),y.assert(i==null||n.shape.length===i.shape.length,()=>"Batch normalization gradient requires mean and scale to have equal ranks.");let{varianceEpsilon:c}=e;c==null&&(c=.001);let l=[o,n,s],u=null;a!=null&&(u=a.shape,l.push(a));let p=null;i!=null&&(p=i.shape,l.push(i));let m=D().getBool("WEBGL_PACK_NORMALIZATION")?new Up(o.shape,n.shape,s.shape,u,p,c):new Gp(o.shape,n.shape,s.shape,u,p,c);return t.runWebGLProgram(m,l,l[0].dtype)},Iv={kernelName:ca,backendName:"webgl",kernelFunc:YV};var Hp=class{constructor(t){this.variableNames=["source"],this.outputShape=t,this.rank=t.length;let e=mt(this.rank);this.customUniforms=[{name:"start",arrayIndex:this.rank,type:"int"}];let o=ZV(this.rank),n,s=t.map((a,i)=>`sourceLoc.${Kh[i]} = start[${i}] + coords.${Kh[i]};`);n=`
        ${e} sourceLoc;
        ${e} coords = getOutputCoords();
        ${s.join(`
`)}
      `,this.userCode=`
      void main() {
        ${n}
        setOutput(getSource(${o}));
      }
    `}},Kh=["x","y","z","w","u","v"];function ZV(r){if(r===1)return"sourceLoc";if(r<=6)return Kh.slice(0,r).map(t=>"sourceLoc."+t).join(",");throw Error(`Slicing for rank ${r} is not yet supported`)}var Kp=class{constructor(t){this.variableNames=["source"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=t,this.rank=t.length,this.customUniforms=[{name:"start",arrayIndex:this.rank,type:"int"}];let e=mt(this.rank),o=Xt("coords",this.rank),n=Xt("sourceLoc",this.rank),s=this.rank===1?"sourceLoc":`vec2(${n.slice(-2).join()})`,a=`getChannel(getSource(${n.join()}), ${s})`,i=`
      result.x = ${a};
      if (++${o[this.rank-1]} < ${t[this.rank-1]}) {
        ++${n[this.rank-1]};
        result.y = ${a};
        --${n[this.rank-1]};
      }
    `,c=this.rank===1?"":`
      --${o[this.rank-1]};
      if (++${o[this.rank-2]} < ${t[this.rank-2]}) {
        ++${n[this.rank-2]};
        result.z = ${a};
        if (++${o[this.rank-1]} < ${t[this.rank-1]}) {
          ++${n[this.rank-1]};
          result.w = ${a};
        }
      }
    `,l=this.rank<=4?`sourceLoc = coords +
            ${e}(${t.map((u,p)=>`start[${p}]`).join()});`:t.map((u,p)=>`${n[p]} = ${o[p]} + start[${p}];`).join(`
`);this.userCode=`
      void main() {
        ${e} coords = getOutputCoords();
        ${e} sourceLoc;
        ${l}
        vec4 result = vec4(0.);
        ${i}
        ${c}
        setOutput(result);
      }
    `}};function QV(r,t,e,o){let n=o.texData.get(r.dataId),s=o.makeTensorInfo(e,r.dtype),a=o.texData.get(s.dataId);Object.assign(a,n),a.refCount=1,a.shape=e,a.dtype=r.dtype;let i=ie.computeFlatOffset(t,y.computeStrides(r.shape));n.slice&&(i+=n.slice.flatOffset),a.slice={flatOffset:i,origDataId:n.slice&&n.slice.origDataId||r.dataId};let c=o.dataRefCount.get(a.slice.origDataId)||1;return o.dataRefCount.set(a.slice.origDataId,c+1),s}function Tr(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{begin:s,size:a}=o,[i,c]=ie.parseSliceParams(n,s,a);if(ie.assertParamsValid(n,i,c),y.sizeFromShape(c)===0)return e.makeTensorInfo(c,n.dtype,[]);if(e.shouldExecuteOnCPU([n])||n.dtype==="string"){let p=e.texData.get(n.dataId),m=gI(p.values,i,c,n.shape,n.dtype);return e.makeTensorInfo(c,n.dtype,m)}let{isPacked:l}=e.texData.get(n.dataId),u=ie.isSliceContinous(n.shape,i,c);if(l||!u){let p=D().getBool("WEBGL_PACK_ARRAY_OPERATIONS")?new Kp(c):new Hp(c),m=[i];return e.runWebGLProgram(p,[n],n.dtype,m)}return e.uploadToGPU(n.dataId),QV(n,i,c,e)}var vv={kernelName:Ga,backendName:"webgl",kernelFunc:Tr};var JV=r=>{let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{blockShape:s,crops:a}=o;y.assert(n.shape.length<=4,()=>"batchToSpaceND for rank > 4 with a WebGL backend not implemented yet");let i=s.reduce((b,N)=>b*N),c=I.getReshaped(n.shape,s,i),l=I.getPermuted(c.length,s.length),u=I.getReshapedPermuted(n.shape,s,i),p=I.getSliceBeginCoords(a,s.length),m=I.getSliceSize(u,a,s.length),f=[],d=K({inputs:{x:n},backend:e,attrs:{shape:c}}),g=Pt({inputs:{x:d},backend:e,attrs:{perm:l}}),h=K({inputs:{x:g},backend:e,attrs:{shape:u}}),x=Tr({inputs:{x:h},backend:e,attrs:{begin:p,size:m}});return f.push(d),f.push(g),f.push(h),f.forEach(b=>e.disposeIntermediateTensorInfo(b)),x},kv={kernelName:Ls,backendName:"webgl",kernelFunc:JV};function tM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,weights:s}=t,{size:a}=o,i=e.readSync(n.dataId),c=e.readSync(s.dataId),l=Ip(i,c,s.dtype,s.shape,a);return e.makeTensorInfo([a],s.dtype,l)}var Ev={kernelName:Bs,backendName:"webgl",kernelFunc:tM};var eM=`
  int r = int(a.r) & int(b.r);
  int g = int(a.g) & int(b.g);
  int rb = int(a.b) & int(b.b);
  int ra = int(a.a) & int(b.a);
  return vec4(r, g, rb, ra);
`,rM=`
  return float(int(a.r) & int(b.r));
`;function oM(r){let{inputs:t,backend:e}=r,{a:o,b:n}=t,s=D().getBool("WEBGL_PACK_BINARY_OPERATIONS"),a=D().getNumber("WEBGL_VERSION");if(e.shouldExecuteOnCPU([o,n])||a===1){let c=e.texData.get(o.dataId).values,l=e.texData.get(n.dataId).values,[u,p]=MT(o.shape,n.shape,c,l,o.dtype),m=e.makeTensorInfo(p,o.dtype),f=e.texData.get(m.dataId);return f.values=u,m}let i;return s?i=new qe(eM,o.shape,n.shape,!1):i=new Be(rM,o.shape,n.shape),e.runWebGLProgram(i,[o,n],o.dtype)}var $v={kernelName:tn,backendName:"webgl",kernelFunc:oM};function nM(r){let{inputs:t,backend:e}=r,{s0:o,s1:n}=t,s=e.readSync(o.dataId),a=e.readSync(n.dataId),i=I.assertAndGetBroadcastShape(Array.from(s),Array.from(a));return e.makeTensorInfo([i.length],"int32",Int32Array.from(i))}var Rv={kernelName:Vs,backendName:"webgl",kernelFunc:nM};var sM="return float(a != b);",qh=Rt({opSnippet:sM,cpuKernelImpl:iI,dtype:"bool"}),Av={kernelName:Tn,backendName:"webgl",kernelFunc:qh};function io(r){let{inputs:t,backend:e}=r,{input:o}=t,n=e.texData.get(o.dataId);return Yt({inputs:{x:n.complexTensorInfos.real},backend:e})}var Dv={kernelName:Fa,backendName:"webgl",kernelFunc:io};var aM="return float(int(x));";function _v(r,t){let e=new de(r.shape,aM),o=t.runWebGLProgram(e,[r],"int32");return{dataId:o.dataId,shape:o.shape,dtype:o.dtype}}function jh(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{dtype:s}=o;if(s==="complex64"){if(n.dtype==="complex64")return Yt({inputs:{x:n},backend:e});let a=lr(n.shape),i=jh({inputs:{x:n},backend:e,attrs:{dtype:"float32"}}),c=Ve({inputs:{real:i,imag:a},backend:e});return a.dispose(),e.disposeIntermediateTensorInfo(i),c}if(n.dtype==="complex64"){let a=io({inputs:{input:n},backend:e}),i=jh({inputs:{x:a},backend:e,attrs:{dtype:s}});return e.disposeIntermediateTensorInfo(a),i}if(!y.hasEncodingLoss(n.dtype,s)){let a=Yt({inputs:{x:n},backend:e});return{dataId:a.dataId,shape:a.shape,dtype:s}}if(e.shouldExecuteOnCPU([n])){let a=e.texData.get(n.dataId).values,[i,c,l]=zT(a,n.shape,n.dtype,s);return e.makeTensorInfo(i,c,l)}if(s==="int32")return _v(n,e);if(s==="bool"){let a=e.makeTensorInfo([],"bool",y.getTypedArrayFromDType("bool",1)),c=qh({inputs:{a:n,b:a},backend:e});return e.disposeIntermediateTensorInfo(a),c}throw new Error(`Error in Cast: failed to cast ${n.dtype} to ${s}`)}var Fv={kernelName:go,backendName:"webgl",kernelFunc:jh};var Ov="return ceil(x);",iM=nt({opSnippet:Ov,packedOpSnippet:Ov,cpuKernelImpl:WT}),Pv={kernelName:en,backendName:"webgl",kernelFunc:iM};var qp=class{constructor(t){this.variableNames=["A"],this.customUniforms=[{name:"minVal",type:"float"},{name:"maxVal",type:"float"}],this.outputShape=t,this.userCode=`

      void main() {
        float value = getAAtOutCoords();
        if (isnan(value)) {
          setOutput(value);
          return;
        }

        setOutput(clamp(value, minVal, maxVal));
      }
    `}};var jp=class{constructor(t){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"minVal",type:"float"},{name:"maxVal",type:"float"}],this.outputShape=t,this.userCode=`
      void main() {
        vec4 value = getAAtOutCoords();

        if (any(isnan(value))) {
          setOutput(value);
          return;
        }

        setOutput(clamp(value, vec4(minVal), vec4(maxVal)));
      }
    `}};function cM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{clipValueMin:s,clipValueMax:a}=o,i;D().getBool("WEBGL_PACK_CLIP")?i=new jp(n.shape):i=new qp(n.shape);let c=[[s],[a]];return e.runWebGLProgram(i,[n],n.dtype,c)}var Lv={kernelName:rn,backendName:"webgl",kernelFunc:cM};var Xp=class{constructor(t){this.variableNames=["real","imag"],this.outputShape=t,this.userCode=`
      void main() {
        float re = abs(getRealAtOutCoords());
        float im = abs(getImagAtOutCoords());
        float mx = max(re, im);

        // sadly the length function in glsl is not underflow-safe
        // (at least not on Intel GPUs). So the safe solution is
        // to ensure underflow-safety in all cases.
        setOutput(
          mx == 0.0 ? 0.0 : mx * length(vec2(1, min(re, im)/mx))
        );
      }
    `}};function Bv(r,t){return{dataId:t.dataId,dtype:t.dtype,shape:r.shape}}function lM(r){let{inputs:t,backend:e}=r,{x:o}=t,n=e.texData.get(o.dataId),s=new Xp(o.shape),a=[Bv(o,n.complexTensorInfos.real),Bv(o,n.complexTensorInfos.imag)];return e.runWebGLProgram(s,a,a[0].dtype)}var Vv={kernelName:zs,backendName:"webgl",kernelFunc:lM};var Yp=class{constructor(t){this.outputShape=[],this.outputShape=I.computeOutShape(t,1),this.variableNames=t.map((a,i)=>`T${i}`);let e=new Array(t.length-1);e[0]=t[0][1];for(let a=1;a<e.length;a++)e[a]=e[a-1]+t[a][1];let o=[`if (yC < ${e[0]}) setOutput(getT0(yR, yC));`];for(let a=1;a<e.length;a++){let i=e[a-1];o.push(`else if (yC < ${e[a]}) setOutput(getT${a}(yR, yC-${i}));`)}let n=e.length,s=e[e.length-1];o.push(`else setOutput(getT${n}(yR, yC-${s}));`),this.userCode=`
      void main() {
        ivec2 coords = getOutputCoords();
        int yR = coords.x;
        int yC = coords.y;

        ${o.join(`
        `)}
      }
    `}};var Qp=class{constructor(t,e){this.packedInputs=!0,this.packedOutput=!0,this.outputShape=[],this.outputShape=I.computeOutShape(t,e);let o=this.outputShape,n=o.length,s=mt(n),a=Xt("coords",n),i=["x","y","z","w","u","v"].slice(0,n);this.variableNames=t.map((g,h)=>`T${h}`);let c=new Array(t.length-1);c[0]=t[0][e];for(let g=1;g<c.length;g++)c[g]=c[g-1]+t[g][e];let l=i[e],u=i.slice(-2),p=i.join(),m=`if (${l} < ${c[0]}) {
        return getChannel(
            getT0(${p}), vec2(${u.join()}));
        }`;for(let g=1;g<c.length;g++){let h=c[g-1];m+=`
        if (${l} < ${c[g]}  && ${l} >= ${c[g-1]}) {
          return getChannel(
            getT${g}(${Zp(i,l,h)}),
            vec2(${Zp(u,l,h)}));
        }`}let f=c.length,d=c[c.length-1];m+=`
        return getChannel(
          getT${f}(${Zp(i,l,d)}),
          vec2(${Zp(u,l,d)}));`,this.userCode=`
      float getValue(${i.map(g=>"int "+g)}) {
        ${m}
      }

      void main() {
        ${s} coords = getOutputCoords();
        vec4 result = vec4(getValue(${a}), 0., 0., 0.);

        ${a[n-1]} = ${a[n-1]} + 1;
        if (${a[n-1]} < ${o[n-1]}) {
          result.g = getValue(${a});
        }

        ${a[n-2]} = ${a[n-2]} + 1;
        if (${a[n-2]} < ${o[n-2]}) {
          result.a = getValue(${a});
        }

        ${a[n-1]} = ${a[n-1]} - 1;
        if (${a[n-2]} < ${o[n-2]} &&
            ${a[n-1]} < ${o[n-1]}) {
          result.b = getValue(${a});
        }
        setOutput(result);
      }
    `}};function Zp(r,t,e){let o=r.indexOf(t);return r.map((s,a)=>a===o?`${s} - ${e}`:s).join()}function ws(r){let{inputs:t,backend:e}=r,{input:o}=t,n=e.texData.get(o.dataId);return Yt({inputs:{x:n.complexTensorInfos.imag},backend:e})}var Mv={kernelName:ma,backendName:"webgl",kernelFunc:ws};function Hi(r,t,e){let o=r[0].dtype;if(o==="complex64"){let f=r.map(b=>io({inputs:{input:b},backend:e})),d=r.map(b=>ws({inputs:{input:b},backend:e})),g=Hi(f,t,e),h=Hi(d,t,e),x=Ve({inputs:{real:g,imag:h},backend:e});return f.forEach(b=>e.disposeIntermediateTensorInfo(b)),d.forEach(b=>e.disposeIntermediateTensorInfo(b)),e.disposeIntermediateTensorInfo(g),e.disposeIntermediateTensorInfo(h),x}let n=e.shouldExecuteOnCPU(r);if(o==="string"&&(n=!0),n){let f=r.map(w=>{let $=[-1,y.sizeFromShape(w.shape.slice(t))];return K({inputs:{x:w},backend:e,attrs:{shape:$}})}),d=f.map(w=>({vals:e.readSync(w.dataId),shape:w.shape})),g=I.computeOutShape(f.map(w=>w.shape),1),h=f[0].shape[0]===1,x=GT(d,g,o,h),b=I.computeOutShape(r.map(w=>w.shape),t),N=e.makeTensorInfo(b,o,x);return f.forEach(w=>e.disposeIntermediateTensorInfo(w)),N}let s=r.filter(f=>y.sizeFromShape(f.shape)>0),a=D().getBool("WEBGL_PACK_ARRAY_OPERATIONS")&&s[0].shape.length>1;if(s.length===1){let f=a?new de(r[0].shape,Ur):new Le(r[0].shape,Ur);return e.runWebGLProgram(f,r,o)}let i=D().getNumber("WEBGL_MAX_TEXTURES_IN_SHADER");if(s.length>i){let f=[];for(let g=0;g<s.length;g+=i){let h=s.slice(g,g+i);f.push(Hi(h,t,e))}let d=Hi(f,t,e);for(let g of f)e.disposeIntermediateTensorInfo(g);return d}if(a){let f=new Qp(s.map(d=>d.shape),t);return e.runWebGLProgram(f,s,o)}let{tensors2D:c,outShape:l}=uM(s,t,e),u=new Yp(c.map(f=>f.shape)),p=e.runWebGLProgram(u,c,o);c.forEach(f=>e.disposeIntermediateTensorInfo(f));let m=K({inputs:{x:p},attrs:{shape:l},backend:e});return e.disposeIntermediateTensorInfo(p),m}function uM(r,t,e){let o=I.computeOutShape(r.map(s=>s.shape),t);return{tensors2D:r.map(s=>K({inputs:{x:s},attrs:{shape:[-1,y.sizeFromShape(s.shape.slice(t))]},backend:e})),outShape:o}}function Xh(r){let{inputs:t,backend:e,attrs:o}=r,{axis:n}=o,s=y.parseAxisParam(n,t[0].shape)[0],a=t.map(l=>l.shape);I.assertParamsConsistent(a,s);let i=I.computeOutShape(t.map(l=>l.shape),s);if(y.sizeFromShape(i)===0)return e.makeTensorInfo(i,t[0].dtype,[]);let c=t.filter(l=>y.sizeFromShape(l.shape)>0);return c.length===1?Yt({inputs:{x:c[0]},backend:e}):Hi(c,s,e)}var zv={kernelName:Ws,backendName:"webgl",kernelFunc:Xh};var Ki=class{constructor(t,e=!1,o=null,n=!1,s=!1){this.variableNames=["x","W"],this.outputShape=t.outShape;let a=t.padInfo.top,i=t.padInfo.left,c=t.strideHeight,l=t.strideWidth,u=t.dilationHeight,p=t.dilationWidth,m=t.filterHeight,f=t.filterWidth,d=Math.floor(t.inChannels/4)*4,g=t.inChannels%4,h=t.dataFormat==="channelsLast",x=h?1:2,b=h?2:3,N=h?3:1,w="",E="";o&&(n?w=`float activation(float a) {
          float b = getPreluActivationWeightsAtOutCoords();
          ${o}
        }`:s?w=`float activation(float a) {
          float b = getLeakyreluAlphaAtOutCoords();
          ${o}
        }`:w=`
          float activation(float x) {
            ${o}
          }
        `,E="result = activation(result);");let $=e?"result += getBiasAtOutCoords();":"";e&&this.variableNames.push("bias"),n&&this.variableNames.push("preluActivationWeights"),s&&this.variableNames.push("leakyreluAlpha"),this.userCode=`
      ${w}

      const ivec2 strides = ivec2(${c}, ${l});
      const ivec2 pads = ivec2(${a}, ${i});

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords[0];
        int d2 = coords[${N}];

        ivec2 xRCCorner =
            ivec2(coords[${x}], coords[${b}]) * strides - pads;
        int xRCorner = xRCCorner.x;
        int xCCorner = xRCCorner.y;

        // Convolve x(?, ?, d1) with w(:, :, d1, d2) to get y(yR, yC, d2).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;
        for (int wR = 0; wR < ${m}; wR++) {
          int xR = xRCorner + wR * ${u};

          if (xR < 0 || xR >= ${t.inHeight}) {
            continue;
          }

          for (int wC = 0; wC < ${f}; wC++) {
            int xC = xCCorner + wC * ${p};

            if (xC < 0 || xC >= ${t.inWidth}) {
              continue;
            }

            for (int d1 = 0; d1 < ${d}; d1 += 4) {
              vec4 wValues = vec4(
                getW(wR, wC, d1, d2),
                getW(wR, wC, d1 + 1, d2),
                getW(wR, wC, d1 + 2, d2),
                getW(wR, wC, d1 + 3, d2)
              );

              if (${h}) {
                vec4 xValues = vec4(
                  getX(batch, xR, xC, d1),
                  getX(batch, xR, xC, d1 + 1),
                  getX(batch, xR, xC, d1 + 2),
                  getX(batch, xR, xC, d1 + 3)
                );
                dotProd += dot(xValues, wValues);
              } else {
                vec4 xValues = vec4(
                  getX(batch, d1, xR, xC),
                  getX(batch, d1 + 1, xR, xC),
                  getX(batch, d1 + 2, xR, xC),
                  getX(batch, d1 + 3, xR, xC)
                );
                dotProd += dot(xValues, wValues);
              }
            }

            if (${g===1}) {

              if (${h}) {
                dotProd +=
                    getX(batch, xR, xC, ${d}) *
                    getW(wR, wC, ${d}, d2);
              } else {
                dotProd +=
                    getX(batch, ${d}, xR, xC) *
                    getW(wR, wC, ${d}, d2);
              }

            } else if (${g===2}) {
              vec2 wValues = vec2(
                getW(wR, wC, ${d}, d2),
                getW(wR, wC, ${d} + 1, d2)
              );

              if (${h}) {
                vec2 xValues = vec2(
                  getX(batch, xR, xC, ${d}),
                  getX(batch, xR, xC, ${d} + 1)
                );
                dotProd += dot(xValues, wValues);
              } else {
                vec2 xValues = vec2(
                  getX(batch, ${d}, xR, xC),
                  getX(batch, ${d} + 1, xR, xC)
                );
                dotProd += dot(xValues, wValues);
              }

            } else if (${g===3}) {
              vec3 wValues = vec3(
                getW(wR, wC, ${d}, d2),
                getW(wR, wC, ${d} + 1, d2),
                getW(wR, wC, ${d} + 2, d2)
              );

              if (${h}) {
                vec3 xValues = vec3(
                  getX(batch, xR, xC, ${d}),
                  getX(batch, xR, xC, ${d} + 1),
                  getX(batch, xR, xC, ${d} + 2)
                );
                dotProd += dot(xValues, wValues);
              } else {
                vec3 xValues = vec3(
                  getX(batch, ${d}, xR, xC),
                  getX(batch, ${d} + 1, xR, xC),
                  getX(batch, ${d} + 2, xR, xC)
                );
                dotProd += dot(xValues, wValues);
              }

            }
          }
        }

        float result = dotProd;
        ${$}
        ${E}
        setOutput(result);
      }
    `}},Jp=class{constructor(t){this.variableNames=["x","W"],this.outputShape=t.outShape;let e=t.padInfo.front,o=t.padInfo.top,n=t.padInfo.left,s=t.strideDepth,a=t.strideHeight,i=t.strideWidth,c=t.dilationDepth,l=t.dilationHeight,u=t.dilationWidth,p=t.filterDepth,m=t.filterHeight,f=t.filterWidth,d=Math.floor(t.inChannels/4)*4,g=t.inChannels%4;this.userCode=`
      const ivec3 strides = ivec3(${s}, ${a}, ${i});
      const ivec3 pads = ivec3(${e}, ${o}, ${n});

      void main() {
        ivec5 coords = getOutputCoords();
        int batch = coords.x;
        int d2 = coords.u;

        ivec3 xFRCCorner = ivec3(coords.y, coords.z, coords.w) * strides - pads;
        int xFCorner = xFRCCorner.x;
        int xRCorner = xFRCCorner.y;
        int xCCorner = xFRCCorner.z;

        // Convolve x(?, ?, ?, d1) with w(:, :, :, d1, d2) to get
        // y(yF, yR, yC, d2). ? = to be determined. : = across all
        // values in that axis.
        float dotProd = 0.0;
        for (int wF = 0; wF < ${p}; wF++) {
          int xF = xFCorner + wF * ${c};

          if (xF < 0 || xF >= ${t.inDepth}) {
            continue;
          }

          for (int wR = 0; wR < ${m}; wR++) {
            int xR = xRCorner + wR * ${l};

            if (xR < 0 || xR >= ${t.inHeight}) {
              continue;
            }

            for (int wC = 0; wC < ${f}; wC++) {
              int xC = xCCorner + wC * ${u};

              if (xC < 0 || xC >= ${t.inWidth}) {
                continue;
              }

              for (int d1 = 0; d1 < ${d}; d1 += 4) {
                vec4 xValues = vec4(
                  getX(batch, xF, xR, xC, d1),
                  getX(batch, xF, xR, xC, d1 + 1),
                  getX(batch, xF, xR, xC, d1 + 2),
                  getX(batch, xF, xR, xC, d1 + 3)
                );
                vec4 wValues = vec4(
                  getW(wF, wR, wC, d1, d2),
                  getW(wF, wR, wC, d1 + 1, d2),
                  getW(wF, wR, wC, d1 + 2, d2),
                  getW(wF, wR, wC, d1 + 3, d2)
                );

                dotProd += dot(xValues, wValues);
              }

              if (${g===1}) {
                dotProd +=
                  getX(batch, xF, xR, xC, ${d}) *
                  getW(wF, wR, wC, ${d}, d2);
              } else if (${g===2}) {
                vec2 xValues = vec2(
                  getX(batch, xF, xR, xC, ${d}),
                  getX(batch, xF, xR, xC, ${d} + 1)
                );
                vec2 wValues = vec2(
                  getW(wF, wR, wC, ${d}, d2),
                  getW(wF, wR, wC, ${d} + 1, d2)
                );
                dotProd += dot(xValues, wValues);
              } else if (${g===3}) {
                vec3 xValues = vec3(
                  getX(batch, xF, xR, xC, ${d}),
                  getX(batch, xF, xR, xC, ${d} + 1),
                  getX(batch, xF, xR, xC, ${d} + 2)
                );
                vec3 wValues = vec3(
                  getW(wF, wR, wC, ${d}, d2),
                  getW(wF, wR, wC, ${d} + 1, d2),
                  getW(wF, wR, wC, ${d} + 2, d2)
                );
                dotProd += dot(xValues, wValues);
              }
            }
          }
        }
        setOutput(dotProd);
      }
    `}};var qi=class{constructor(t,e=!1,o=null,n=!1,s=!1){this.variableNames=["x","W"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"pads",type:"ivec2"},{name:"strides",type:"ivec2"},{name:"dilations",type:"ivec2"},{name:"inDims",type:"ivec2"}],this.outputShape=t.outShape,this.enableShapeUniforms=At(this.outputShape.length);let a=t.padInfo.left,i=t.strideWidth,c=t.dilationWidth,l=t.filterHeight,u=t.filterWidth,p=u,m=`
       int xR; int xC; int xCOffset;
       vec4 wTexel; vec4 previous; vec4 final;`;for(let h=0;h<u;h++)m+=`
           vec4 xTexelC${h*2};
           int xTexelC${h*2}Ready;
           vec4 xTexelC${h*2+1};
           int xTexelC${h*2+1}Ready;
           vec4 xC${h};`;m+=`
     for (int r = 0; r < ${l}; r++) {
      for (int d1 = 0; d1 < ${t.inChannels}; d1 += 2) {
       `;for(let h=0;h<u;h++)m+=`
           xTexelC${h*2} = vec4(0.0);
           xTexelC${h*2}Ready = 0;
           xTexelC${h*2+1} = vec4(0.0);
           xTexelC${h*2+1}Ready = 0;
           xC${h} = vec4(0.0);`;m+=`
         xR = xRCorner + r * dilations[0];
         if (xR >=0 && xR < inDims[0]) {
       `;for(let h=0;h<(p+1)/2;h++){let x=h*2;if(m+=`
           xC = xCCorner + ${x*c};
           `,i===1){if(x<u&&(a%2===1?(m+=`
                 xCOffset = xC + 1;
                 if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${x}Ready == 0) {
                   xTexelC${x} = getX(batch, xR, xCOffset, d1);

                   // Need to manually clear unused channels in case
                   // we're reading from recycled texture.
                   if (xCOffset + 1 >= inDims[1]) {
                     xTexelC${x}.zw = vec2(0.0);
                   }
                   xTexelC${x}Ready = 1;
                 }
               `,c===1&&x>0?m+=`
                 xC${x} = vec4(xTexelC${x-2}.zw, xTexelC${x}.xy);
                 `:m+=`
                   xCOffset = xC + 1 - 2;

                   if (xCOffset >= 0 && xCOffset < inDims[1]) {
                     previous = getX(batch, xR, xCOffset, d1);

                     // Need to manually clear unused channels in case
                     // we're reading from recycled texture.
                     if (xCOffset + 1 >= inDims[1]) {
                       previous.zw = vec2(0.0);
                     }

                     xC${x} = vec4(previous.zw, xTexelC${x}.xy);
                   } else {
                     xC${x} = vec4(0.0, 0.0, xTexelC${x}.xy);
                   }
                   `):m+=`
                 if (xC >= 0 && xC < inDims[1] && xTexelC${x}Ready == 0) {
                   xTexelC${x} = getX(batch, xR, xC, d1);
                   if (xC + 1 >= inDims[1]) {
                     xTexelC${x}.zw = vec2(0.0);
                   }
                   xTexelC${x}Ready = 1;
                 }

                 xC${x} = xTexelC${x};
                 `,x+1<u)){let b=a%2===0?y.nearestLargerEven(c):c;c%2===0&&a%2===1||c%2!==0&&a%2!==1?(m+=`
                   xCOffset = xC + imod(pads[1], 2) + ${b};

                   if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${x+1}Ready == 0) {
                     xTexelC${x+1} = getX(batch, xR, xCOffset, d1);

                     // Need to manually clear unused channels in case
                     // we're reading from recycled texture.
                     if (xCOffset + 1 >= inDims[1]) {
                       xTexelC${x+1}.zw = vec2(0.0);
                     }
                     xTexelC${x+1}Ready = 1;
                   }
                   `,c>1?m+=`
                     xCOffset -= 2;
                     if (xCOffset >= 0 && xCOffset < inDims[1]) {
                      previous = getX(batch, xR, xCOffset, d1);
                      xC${x+1} = vec4(previous.zw, xTexelC${x+1}.xy);
                     } else {
                      xC${x+1} = vec4(0.0, 0.0, xTexelC${x+1}.xy);
                     }
                     `:m+=`
                     xC${x+1} = vec4(xTexelC${x}.zw, xTexelC${x+1}.xy);
                     `):b===1?m+=`
                     xC${x+1} = xTexelC${x};
                     `:m+=`
                     xCOffset = xC + ${b};

                     if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${x+1}Ready == 0) {
                       xTexelC${x+1} = getX(batch, xR, xCOffset, d1);
                       if (xCOffset + 1 >= inDims[1]) {
                         xTexelC${x+1}.zw = vec2(0.0);
                       }
                       xTexelC${x+1}Ready = 1;
                     }

                     xC${x+1} = xTexelC${x+1};
                     `}}else x<u&&(a%2===1?(m+=`
                 xCOffset = xC + 1 - strides[1];
                 if(xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${x}Ready == 0) {
                   xTexelC${x} = getX(batch, xR, xCOffset, d1);
                   // Need to manually clear unused channels in case
                   // we're reading from recycled texture.
                   if (xCOffset + 1 >= inDims[1]) {
                     xTexelC${x}.zw = vec2(0.0);
                   }
                   xTexelC${x}Ready = 1;
                 }

                 if(xC + 1 >= 0 && xC + 1 < inDims[1] && xTexelC${x+1}Ready == 0) {
                   xTexelC${x+1} = getX(batch, xR, xC + 1, d1);
                   // Need to manually clear unused channels in case
                   // we're reading from recycled texture.
                   if (xC + 2 >= inDims[1]) {
                     xTexelC${x+1}.zw = vec2(0.0);
                   }
                   xTexelC${x+1}Ready = 1;
                 }

                 xC${x} = vec4(xTexelC${x}.zw, xTexelC${x+1}.zw);
               `,x+1<u&&(m+=`
                   final = vec4(0.0);
                   xCOffset = xC + 1 + strides[1];
                   if(xCOffset >= 0 && xCOffset < inDims[1]) {
                     final = getX(batch, xR, xCOffset, d1);
                   }
                   xC${x+1} = vec4(xTexelC${x+1}.xy, final.xy);
                 `)):(m+=`
                 if(xC >= 0 && xC < inDims[1] && xTexelC${x}Ready == 0) {
                   xTexelC${x} = getX(batch, xR, xC, d1);
                   if (xC + 1 >= inDims[1]) {
                     xTexelC${x}.zw = vec2(0.0);
                   }
                   xTexelC${x}Ready = 1;
                 }

                 xCOffset = xC + strides[1];
                 if(xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${x+1}Ready == 0) {
                   xTexelC${x+1} = getX(batch, xR, xCOffset, d1);
                   if (xCOffset + 1 >= inDims[1]) {
                     xTexelC${x+1}.zw = vec2(0.);
                   }
                   xTexelC${x+1}Ready = 1;
                 }

                 xC${x} = vec4(
                   xTexelC${x}.xy, xTexelC${x+1}.xy);
               `,x+1<u&&(m+=`
                   xC${x+1} = vec4(xTexelC${x}.zw, xTexelC${x+1}.zw);
                 `)));x<u&&(m+=`
             wTexel = getW(r, ${x}, d1, d2);
             dotProd += xC${x}.xxzz * vec4(wTexel.xy, wTexel.xy);
             if(d1 + 1 < ${t.inChannels}) {
               dotProd += xC${x}.yyww * vec4(wTexel.zw, wTexel.zw);
             }
           `,x+1<u&&(m+=`
               wTexel = getW(r, ${x+1}, d1, d2);
               dotProd += xC${x+1}.xxzz * vec4(wTexel.xy, wTexel.xy);
               if(d1 + 1 < ${t.inChannels}) {
                 dotProd += xC${x+1}.yyww * vec4(wTexel.zw, wTexel.zw);
               }
             `))}m+=`
     }
   `,m+=`
     }
   `,m+=`
     }
   `;let f="",d="";o&&(n?f=`vec4 activation(vec4 a) {
           vec4 b = getPreluActivationWeightsAtOutCoords();
           ${o}
         }`:s?f=`vec4 activation(vec4 a) {
           vec4 b = getLeakyreluAlphaAtOutCoords();
           ${o}
         }`:f=`vec4 activation(vec4 x) {
           ${o}
         }`,d="result = activation(result);");let g=e?"result += getBiasAtOutCoords();":"";e&&this.variableNames.push("bias"),n&&this.variableNames.push("preluActivationWeights"),s&&this.variableNames.push("leakyreluAlpha"),this.userCode=`
       ${f}

       void main() {
         ivec4 coords = getOutputCoords();
         int batch = coords.x;
         ivec2 xRCCorner = coords.yz * strides - pads;
         int d2 = coords.w;
         int xRCorner = xRCCorner.x;
         int xCCorner = xRCCorner.y;

         //intialize dotProd with a small epsilon seems to reduce GPU accuracy loss.
         vec4 dotProd = vec4(0.000000000000001);

         ${m}

         vec4 result = dotProd - vec4(0.000000000000001);
         ${g}
         ${d}
         setOutput(result);
       }
     `}};var tm=class{constructor(t,e){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"inputShape",type:"ivec4"},{name:"pad",type:"ivec2"},{name:"stride",type:"ivec2"},{name:"dilation",type:"ivec2"},{name:"inChannels",type:"int"},{name:"itemsPerBlockRow",type:"int"},{name:"outWidth",type:"int"}],this.outputShape=t,this.enableShapeUniforms=At(this.outputShape.length);let{dataFormat:o}=e,n=Wt(),s=o==="channelsLast",a=s?1:2,i=s?2:3,c=this.enableShapeUniforms?"if(blockIndex < outShape[2] && pos < outShape[1]) {":`if(blockIndex < ${t[2]} && pos < ${t[1]}) {`,l="";for(let u=0;u<=1;u++)for(let p=0;p<=1;p++)l+=`
          blockIndex = rc.z + ${p};
          pos = rc.y + ${u};

          ${c}
            offsetY = int(blockIndex / outWidth) * stride[0] - pad[0];
            d0 = offsetY + dilation[0] * (pos / itemsPerBlockRow);

            if(d0 < inputShape[${a}] && d0 >= 0) {
              // Use custom imod instead mod. On Intel GPU, mod may generate
              // unexpected value.
              // github.com/tensorflow/tfjs/issues/5447
              offsetX = imod(blockIndex, outWidth) * stride[1] - pad[1];
              d1 = offsetX + dilation[1] * (imod(pos, itemsPerBlockRow) /
                  inChannels);

              if(d1 < inputShape[${i}] && d1 >= 0) {

                ch = imod(pos, inChannels);

                if (${s}) {
                  innerDims = vec2(d1, ch);
                  result[${u*2+p}] = getChannel(
                    getA(rc.x, d0, int(innerDims.x),
                    int(innerDims.y)), innerDims);
                } else {
                  innerDims = vec2(d0, d1);
                  result[${u*2+p}] = getChannel(
                    getA(rc.x, ch, int(innerDims.x),
                    int(innerDims.y)), innerDims);
                }
              }
            }
          }
        `;this.userCode=`
      void main() {
        ivec3 rc = getOutputCoords();

        vec4 result = vec4(0);

        int blockIndex, pos, offsetY, d0, offsetX, d1, ch;
        vec2 innerDims;

        ${l}

        ${n.output} = result;
      }
    `}};function em(r,t){let e=r.length;return e>=3?t?[...r.slice(0,-3),r[e-3]*r[e-2],r[e-1]]:[...r.slice(0,-3),r[e-3],r[e-2]*r[e-1]]:!t&&e===1&&r[0]>1?[r[0],1]:null}function rm({x:r,filter:t,convInfo:e,backend:o,bias:n=null,preluActivationWeights:s=null,leakyreluAlpha:a=0,activation:i=null}){let c=r.shape,l=o.texData.get(r.dataId),u=e.inChannels,p=c[0]*c[1]*c[2],m=e.outChannels,f=e.dataFormat==="channelsLast",d=!1,g=!1,h,x=[];if(s!=null){let w=em(s.shape,f);w!=null&&(s=K({inputs:{x:s},backend:o,attrs:{shape:w}}),x.push(s))}if(n!=null){let w=em(n.shape,f);w!=null&&(n=K({inputs:{x:n},backend:o,attrs:{shape:w}}),x.push(n))}if(!((p===1||m===1)&&u>Hh)&&l.isPacked&&f&&l.texture!=null&&c[2]%2!==0&&y.arraysEqual(l.shape.slice(-3),c.slice(-3))){let w=c[0]*c[1]*(c[2]+1),E={dataId:r.dataId,shape:[1,w,e.inChannels],dtype:r.dtype},$=l.shape;l.shape=l.shape.slice(),l.shape[l.shape.length-2]++,y.assert(gs(l.shape,E.shape),()=>`packed reshape ${l.shape} to ${E.shape} isn't free`);let R=K({inputs:{x:t},backend:o,attrs:{shape:[1,e.inChannels,e.outChannels]}});x.push(R);let A=Ss({a:E,b:R,backend:o,transposeA:d,transposeB:g,bias:n,activation:i,preluActivationWeights:s,leakyreluAlpha:a}),_=o.texData.get(A.dataId);y.assert(_.isPacked,()=>"batchMatMul result is expected to be packed"),l.shape=$,_.shape=e.outShape,h=Yt({inputs:{x:A},backend:o}),h.shape=e.outShape,x.push(A)}else{let w=e.outHeight*e.outWidth,E=K({inputs:{x:r},backend:o,attrs:{shape:f?[e.batchSize,w,e.inChannels]:[e.batchSize,e.inChannels,w]}}),$=K({inputs:{x:t},backend:o,attrs:{shape:[1,e.inChannels,e.outChannels]}}),R=Ss({a:f?E:$,b:f?$:E,transposeA:!f,transposeB:g,backend:o,bias:n,activation:i,preluActivationWeights:s,leakyreluAlpha:a});h=K({inputs:{x:R},backend:o,attrs:{shape:e.outShape}}),x.push(E),x.push($),x.push(R)}for(let w of x)o.disposeIntermediateTensorInfo(w);return h}function om({x:r,filter:t,convInfo:e,backend:o,bias:n=null,preluActivationWeights:s=null,leakyreluAlpha:a=0,activation:i=null}){let{filterWidth:c,filterHeight:l,inChannels:u,outWidth:p,outHeight:m,dataFormat:f}=e,d=f==="channelsLast",g=c*l*u,h=m*p,x=[e.batchSize,g,h],b=!0,N=!1,w=[];if(s!=null){let z=em(s.shape,d);z!=null&&(s=K({inputs:{x:s},backend:o,attrs:{shape:z}}),w.push(s))}if(n!=null){let z=em(n.shape,d);z!=null&&(n=K({inputs:{x:n},backend:o,attrs:{shape:z}}),w.push(n))}let E=K({inputs:{x:t},backend:o,attrs:{shape:[1,g,y.sizeFromShape(t.shape)/g]}});w.push(E);let $=new tm(x,e),R=[r.shape,[e.padInfo.top,e.padInfo.left],[e.strideHeight,e.strideWidth],[e.dilationHeight,e.dilationWidth],[e.inChannels],[e.filterWidth*e.inChannels],[e.outWidth]],A=o.runWebGLProgram($,[r],"float32",R),_=K({inputs:{x:A},backend:o,attrs:{shape:x}});w.push(A),w.push(_);let F=n!=null,O=s!=null,L=i==="leakyrelu",B=i?ao(i,!0):null,M=new Ui(d?_.shape:E.shape,d?E.shape:_.shape,d?[e.batchSize,h,e.outChannels]:[e.batchSize,e.outChannels,h],b,N,F,B,O,L),V=d?[_,E]:[E,_];if(n&&V.push(n),O&&V.push(s),L){let z=o.makeTensorInfo([],"float32",y.createScalarValue(a,"float32"));V.push(z),w.push(z)}let G=o.runWebGLProgram(M,V,"float32"),U=K({inputs:{x:G},backend:o,attrs:{shape:e.outShape}});w.push(G);for(let z of w)o.disposeIntermediateTensorInfo(z);return U}function pM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s}=t,{strides:a,pad:i,dataFormat:c,dilations:l,dimRoundingMode:u}=o,p=I.convertConv2DDataFormat(c),m=I.computeConv2DInfo(n.shape,s.shape,a,l,i,u,!1,p),f;if(m.filterHeight===1&&m.filterWidth===1&&m.dilationHeight===1&&m.dilationWidth===1&&m.strideHeight===1&&m.strideWidth===1&&(m.padInfo.type==="SAME"||m.padInfo.type==="VALID"))f=rm({x:n,filter:s,convInfo:m,backend:e});else if(m.strideWidth<=2&&p==="channelsLast"&&D().getBool("WEBGL_EXP_CONV")){let g=new qi(m),h=[[m.padInfo.top,m.padInfo.left],[m.strideHeight,m.strideWidth],[m.dilationHeight,m.dilationWidth],[m.inHeight,m.inWidth]];f=e.runWebGLProgram(g,[n,s],"float32",h)}else if(D().getBool("WEBGL_CONV_IM2COL"))f=om({x:n,filter:s,convInfo:m,backend:e});else{let g=new Ki(m);f=e.runWebGLProgram(g,[n,s],"float32")}let d=K({inputs:{x:f},backend:e,attrs:{shape:m.outShape}});return e.disposeIntermediateTensorInfo(f),d}var Wv={kernelName:Gs,backendName:"webgl",kernelFunc:pM};var nm=class{constructor(t){this.variableNames=["x","dy"],this.outputShape=t.filterShape;let e=t.strideHeight,o=t.strideWidth,n=t.padInfo.top,s=t.padInfo.left,a=t.dataFormat==="channelsLast";this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int wR = coords.x;
        int wC = coords.y;
        int d1 = coords.z;
        int d2 = coords.w;

        // Convolve x(?, ?, d1) with dy(:, :, d2) to get dw(wR, wC, d1, d2).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;

        for (int b = 0; b < ${t.batchSize}; b++) {
          for (int yR = 0; yR < ${t.outHeight}; yR++) {
            int xR = wR + yR * ${e} - ${n};

            if (xR < 0 || xR >= ${t.inHeight}) {
              continue;
            }

            for (int yC = 0; yC < ${t.outWidth}; yC++) {
              int xC = wC + yC * ${o} - ${s};

              if (xC < 0 || xC >= ${t.inWidth}) {
                continue;
              }

              ${a?`float dyValue = getDy(b, yR, yC, d2);
              float xValue = getX(b, xR, xC, d1);
              dotProd += (xValue * dyValue);`:`float dyValue = getDy(b, d2, yR, yC);
              float xValue = getX(b, d1, xR, xC);
              dotProd += (xValue * dyValue);`}
            }
          }
        }
        setOutput(dotProd);
      }
    `}},sm=class{constructor(t){this.variableNames=["dy","W"],this.outputShape=t.inShape;let e=t.filterHeight,o=t.filterWidth,n=t.strideHeight,s=t.strideWidth,a=t.dataFormat==="channelsLast",i=e-1-t.padInfo.top,c=o-1-t.padInfo.left,l=a?1:2,u=a?2:3,p=a?3:1;this.userCode=`
      const ivec2 pads = ivec2(${i}, ${c});

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords[0];
        int d1 = coords[${p}];

        ivec2 dyCorner = ivec2(coords[${l}], coords[${u}]) - pads;
        int dyRCorner = dyCorner.x;
        int dyCCorner = dyCorner.y;

        // Convolve dy(?, ?, d2) with w(:, :, d1, d2) to compute dx(xR, xC, d1).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;
        for (int wR = 0; wR < ${e}; wR++) {
          float dyR = float(dyRCorner + wR) / ${n}.0;

          if (dyR < 0.0 || dyR >= ${t.outHeight}.0 || fract(dyR) > 0.0) {
            continue;
          }
          int idyR = int(dyR);

          int wRPerm = ${e} - 1 - wR;

          for (int wC = 0; wC < ${o}; wC++) {
            float dyC = float(dyCCorner + wC) / ${s}.0;

            if (dyC < 0.0 || dyC >= ${t.outWidth}.0 ||
                fract(dyC) > 0.0) {
              continue;
            }
            int idyC = int(dyC);

            int wCPerm = ${o} - 1 - wC;

            for (int d2 = 0; d2 < ${t.outChannels}; d2++) {

              if (${a}) {
                float xValue = getDy(batch, idyR, idyC, d2);
                float wValue = getW(wRPerm, wCPerm, d1, d2);
                dotProd += xValue * wValue;
              } else {
                float xValue = getDy(batch, d2, idyR, idyC);
                float wValue = getW(wRPerm, wCPerm, d1, d2);
                dotProd += xValue * wValue;
              }

            }
          }
        }
        setOutput(dotProd);
      }
    `}},am=class{constructor(t){this.variableNames=["x","dy"],this.outputShape=t.filterShape;let e=t.strideDepth,o=t.strideHeight,n=t.strideWidth,s=t.padInfo.front,a=t.padInfo.top,i=t.padInfo.left;this.userCode=`
      void main() {
        ivec5 coords = getOutputCoords();
        int wF = coords.x;
        int wR = coords.y;
        int wC = coords.z;
        int d1 = coords.w;
        int d2 = coords.u;

        float dotProd = 0.0;

        for (int b = 0; b < ${t.batchSize}; b++) {
          for (int yF = 0; yF < ${t.outDepth}; yF++) {
            int xF = wF + yF * ${e} - ${s};

            if (xF < 0 || xF >= ${t.inDepth}) {
              continue;
            }

            for (int yR = 0; yR < ${t.outHeight}; yR++) {
              int xR = wR + yR * ${o} - ${a};

              if (xR < 0 || xR >= ${t.inHeight}) {
                continue;
              }

              for (int yC = 0; yC < ${t.outWidth}; yC++) {
                int xC = wC + yC * ${n} - ${i};

                if (xC < 0 || xC >= ${t.inWidth}) {
                  continue;
                }

                float dyValue = getDy(b, yF, yR, yC, d2);
                float xValue = getX(b, xF, xR, xC, d1);
                dotProd += (xValue * dyValue);
              }
            }
          }
        }
        setOutput(dotProd);
      }
    `}},im=class{constructor(t){this.variableNames=["dy","W"],this.outputShape=t.inShape;let e=t.filterDepth,o=t.filterHeight,n=t.filterWidth,s=t.strideDepth,a=t.strideHeight,i=t.strideWidth,c=e-1-t.padInfo.front,l=o-1-t.padInfo.top,u=n-1-t.padInfo.left;this.userCode=`
      const ivec3 pads = ivec3(${c}, ${l}, ${u});

      void main() {
        ivec5 coords = getOutputCoords();
        int batch = coords.x;
        int d1 = coords.u;


        ivec3 dyCorner = ivec3(coords.y, coords.z, coords.w) - pads;
        int dyFCorner = dyCorner.x;
        int dyRCorner = dyCorner.y;
        int dyCCorner = dyCorner.z;

        float dotProd = 0.0;
        for (int wF = 0; wF < ${e}; wF++) {
          float dyF = float(dyFCorner + wF) / ${s}.0;

          if (dyF < 0.0 || dyF >= ${t.outDepth}.0 || fract(dyF) > 0.0) {
            continue;
          }
          int idyF = int(dyF);

          int wFPerm = ${e} - 1 - wF;

          for (int wR = 0; wR < ${o}; wR++) {
            float dyR = float(dyRCorner + wR) / ${a}.0;

            if (dyR < 0.0 || dyR >= ${t.outHeight}.0 ||
              fract(dyR) > 0.0) {
              continue;
            }
            int idyR = int(dyR);

            int wRPerm = ${o} - 1 - wR;

            for (int wC = 0; wC < ${n}; wC++) {
              float dyC = float(dyCCorner + wC) / ${i}.0;

              if (dyC < 0.0 || dyC >= ${t.outWidth}.0 ||
                  fract(dyC) > 0.0) {
                continue;
              }
              int idyC = int(dyC);

              int wCPerm = ${n} - 1 - wC;

              for (int d2 = 0; d2 < ${t.outChannels}; d2++) {
                float xValue = getDy(batch, idyF, idyR, idyC, d2);
                float wValue = getW(wFPerm, wRPerm, wCPerm, d1, d2);
                dotProd += xValue * wValue;
              }
            }
          }
        }
        setOutput(dotProd);
      }
    `}};function mM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,dy:s}=t,{strides:a,pad:i,dataFormat:c,dimRoundingMode:l,filterShape:u}=o,p=I.convertConv2DDataFormat(c),m=I.computeConv2DInfo(n.shape,u,a,1,i,l,!1,p),f=new nm(m);return e.runWebGLProgram(f,[n,s],"float32")}var Gv={kernelName:Us,backendName:"webgl",kernelFunc:mM};var cm=class{constructor(t){this.variableNames=["dy","W"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"strides",type:"vec2"}],this.outputShape=t.inShape,this.enableShapeUniforms=At(this.outputShape.length);let e=t.filterHeight,o=t.filterWidth,n=e-1-t.padInfo.top,s=o-1-t.padInfo.left;this.userCode=`
      const ivec2 pads = ivec2(${n}, ${s});

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords[0];
        int d1 = coords[3];

        ivec2 dyCorner = ivec2(coords[1], coords[2]) - pads;
        int dyRCorner = dyCorner.x;
        int dyCCorner = dyCorner.y;

        vec4 result = vec4(0.);
        for (int wR = 0; wR < ${e}; wR++) {
          float dyR = float(dyRCorner + wR) / strides[0];
          if (dyR < 0.0 || dyR >= ${t.outHeight}.0 || fract(dyR) > 0.0) {
            continue;
          }
          int idyR = int(dyR);
          int wRPerm = ${e} - 1 - wR;

          for (int wC = 0; wC < ${o}; wC++) {
            int wCPerm = ${o} - 1 - wC;

            float dyC = float(dyCCorner + wC) / strides[1];
            bool idyCVal = (dyC >= 0.0) && (dyC < ${t.outWidth}.0)
              && (fract(dyC) == 0.0);
            int idyC = int(dyC);

            float dyC2 = float(dyCCorner + wC + 1) / strides[1];
            bool idyCVal2 = (dyC2 >= 0.0) && (dyC2 < ${t.outWidth}.0)
              && (fract(dyC2) == 0.0);
            int idyC2 = int(dyC2);

            if (idyCVal && idyCVal2) {
              for (int d2 = 0; d2 < ${t.outChannels}; d2 += 2) {
                vec4 wValue = getW(wRPerm, wCPerm, d1, d2);
                vec4 dySample = getDy(batch, idyR, idyC, d2);
                vec4 dySample2 = (idyC / 2 == idyC2 / 2) ?
                  dySample : getDy(batch, idyR, idyC2, d2);

                vec2 dyValue = mod(float(idyC), 2.) == 0. ?
                  dySample.xy : dySample.zw;
                result.xy += vec2(dot(dyValue, wValue.xy),
                  dot(dyValue, wValue.zw));

                dyValue = mod(float(idyC2), 2.) == 0. ?
                  dySample2.xy : dySample2.zw;
                result.zw += vec2(dot(dyValue, wValue.xy),
                  dot(dyValue, wValue.zw));
              }
            } else if (idyCVal) {
              for (int d2 = 0; d2 < ${t.outChannels}; d2 += 2) {
                vec4 wValue = getW(wRPerm, wCPerm, d1, d2);
                vec4 dySample = getDy(batch, idyR, idyC, d2);
                vec2 dyValue = mod(float(idyC), 2.) == 0. ?
                  dySample.xy : dySample.zw;
                result.xy += vec2(dot(dyValue, wValue.xy),
                  dot(dyValue, wValue.zw));
              }
            } else if (idyCVal2) {
              for (int d2 = 0; d2 < ${t.outChannels}; d2 += 2) {
                vec4 wValue = getW(wRPerm, wCPerm, d1, d2);
                vec4 dySample = getDy(batch, idyR, idyC2, d2);
                vec2 dyValue = mod(float(idyC2), 2.) == 0. ?
                  dySample.xy : dySample.zw;
                result.zw += vec2(dot(dyValue, wValue.xy),
                  dot(dyValue, wValue.zw));
              }
            }
          }
        }
        setOutput(result);
      }
    `}};function fM(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,filter:s}=t,{inputShape:a,strides:i,pad:c,dataFormat:l,dimRoundingMode:u}=o,p=I.convertConv2DDataFormat(l),m=I.computeConv2DInfo(a,s.shape,i,1,c,u,!1,p);if(D().getBool("WEBGL_PACK_CONV2DTRANSPOSE")&&p==="channelsLast"){let f=[[m.strideHeight,m.strideWidth]],d=new cm(m);return e.runWebGLProgram(d,[n,s],"float32",f)}else{let f=new sm(m);return e.runWebGLProgram(f,[n,s],"float32")}}var Uv={kernelName:Hs,backendName:"webgl",kernelFunc:fM};function dM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s}=t,{strides:a,pad:i,dilations:c}=o,l=I.computeConv3DInfo(n.shape,s.shape,a,c,i),u=new Jp(l);return e.runWebGLProgram(u,[n,s],"float32")}var Hv={kernelName:Ks,backendName:"webgl",kernelFunc:dM};function hM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,dy:s}=t,{strides:a,pad:i,filterShape:c}=o,l=I.computeConv3DInfo(n.shape,c,a,1,i),u=new am(l);return e.runWebGLProgram(u,[n,s],"float32")}var Kv={kernelName:ul,backendName:"webgl",kernelFunc:hM};function gM(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,filter:s}=t,{pad:a,strides:i,inputShape:c}=o,l=I.computeConv3DInfo(c,s.shape,i,1,a),u=new im(l);return e.runWebGLProgram(u,[n,s],"float32")}var qv={kernelName:qs,backendName:"webgl",kernelFunc:gM};var xM=hr+`
  return cos(x);
`,yM=`
  vec4 result = cos(x);
  bvec4 isNaN = isnan(x);
  ${je}
  return result;
`,bM=nt({opSnippet:xM,packedOpSnippet:yM}),jv={kernelName:"Cos",backendName:"webgl",kernelFunc:bM};var CM=`
  float e2x = exp(-x);
  return (e2x + 1.0 / e2x) / 2.0;
`,SM=nt({opSnippet:CM}),Xv={kernelName:on,backendName:"webgl",kernelFunc:SM};var lm=class{constructor(t,e,o,n,s){this.variableNames=["Image","Boxes","BoxInd"],this.outputShape=[];let[a,i,c,l]=t,[u]=e,[p,m]=o;this.outputShape=[u,p,m,l];let f=n==="bilinear"?1:0,[d,g]=[`${i-1}.0`,`${c-1}.0`],[h,x,b]=p>1?[`${(i-1)/(p-1)}`,"(y2-y1) * height_ratio",`y1*${d} + float(y)*(height_scale)`]:["0.0","0.0",`0.5 * (y1+y2) * ${d}`],[N,w,E]=m>1?[`${(c-1)/(m-1)}`,"(x2-x1) * width_ratio",`x1*${g} + float(x)*(width_scale)`]:["0.0","0.0",`0.5 * (x1+x2) * ${g}`];this.userCode=`
      const float height_ratio = float(${h});
      const float width_ratio = float(${N});
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int y = coords[1];
        int x = coords[2];
        int d = coords[3];

        // get box vals
        float y1 = getBoxes(b,0);
        float x1 = getBoxes(b,1);
        float y2 = getBoxes(b,2);
        float x2 = getBoxes(b,3);

        // get image in batch index
        int bInd = round(getBoxInd(b));
        if(bInd < 0 || bInd >= ${a}) {
          return;
        }

        float height_scale = ${x};
        float width_scale = ${w};

        float in_y = ${b};
        if( in_y < 0.0 || in_y > ${d} ) {
          setOutput(float(${s}));
          return;
        }
        float in_x = ${E};
        if( in_x < 0.0 || in_x > ${g} ) {
          setOutput(float(${s}));
          return;
        }

        vec2 sourceFracIndexCR = vec2(in_x,in_y);
        if(${f} == 1) {
          // Compute the four integer indices.
          ivec2 sourceFloorCR = ivec2(sourceFracIndexCR);
          ivec2 sourceCeilCR = ivec2(ceil(sourceFracIndexCR));

          float topLeft = getImage(b, sourceFloorCR.y, sourceFloorCR.x, d);
          float bottomLeft = getImage(b, sourceCeilCR.y, sourceFloorCR.x, d);
          float topRight = getImage(b, sourceFloorCR.y, sourceCeilCR.x, d);
          float bottomRight = getImage(b, sourceCeilCR.y, sourceCeilCR.x, d);

          vec2 fracCR = sourceFracIndexCR - vec2(sourceFloorCR);

          float top = topLeft + (topRight - topLeft) * fracCR.x;
          float bottom = bottomLeft + (bottomRight - bottomLeft) * fracCR.x;
          float newValue = top + (bottom - top) * fracCR.y;
          setOutput(newValue);
        } else {
          // Compute the coordinators of nearest neighbor point.
          ivec2 sourceNearestCR = ivec2(floor(
            sourceFracIndexCR + vec2(0.5,0.5)));
          float newValue = getImage(b, sourceNearestCR.y, sourceNearestCR.x, d);
          setOutput(newValue);
        }
      }
    `}};var wM=r=>{let{inputs:t,backend:e,attrs:o}=r,{image:n,boxes:s,boxInd:a}=t,{cropSize:i,method:c,extrapolationValue:l}=o,u=new lm(n.shape,s.shape,i,c,l);return e.runWebGLProgram(u,[n,s,a],"float32")},Yv={kernelName:Ys,backendName:"webgl",kernelFunc:wM};var Ns;(function(r){r.Prod="*",r.Sum="+"})(Ns||(Ns={}));var Qc=class{constructor(t,e,o,n){this.op=t,this.outputShape=e,this.variableNames=["x"],this.customUniforms=[{name:"index",type:"float"}];let s=this.outputShape.length,a=this.op===Ns.Prod?"1.0":"0.0",i=o?a:`getX(${Zv(s,"coords",this.op)})`,c=this.outputShape[this.outputShape.length-1],l="",u="";o?(l=n?`end != ${c-1}`:"end != 0",u=n?"end + 1":"end - 1"):(l=n?`end + pow2 < ${c}`:"end >= pow2",u=n?"end + pow2":"end - pow2"),this.userCode=`
      void main() {
        ${mt(s)} coords = getOutputCoords();
        int end = ${Qv(s,"coords",this.op)};
        float val = ${i};
        int pow2 = int(pow(2.0, index));
        if (${l}) {
          int idx = ${u};
          ${Qv(s,"coords",this.op)} = idx;
          val ${this.op}= getX(${Zv(s,"coords",this.op)});
        }
        setOutput(val);
      }
    `}};function Zv(r,t,e){if(r===1)return`${t}`;if(r===2)return`${t}.x, ${t}.y`;if(r===3)return`${t}.x, ${t}.y, ${t}.z`;if(r===4)return`${t}.x, ${t}.y, ${t}.z, ${t}.w`;throw new Error(`Cumulative ${e} for rank ${r} is not yet supported`)}function Qv(r,t,e){if(r===1)return`${t}`;if(r===2)return`${t}.y`;if(r===3)return`${t}.z`;if(r===4)return`${t}.w`;throw new Error(`Cumulative ${e} for rank ${r} is not yet supported`)}function um(r,t,e,o,n,s){let a=t.shape.length,i=I.getAxesPermutation([o],a),c=t;i!=null&&(c=Pt({inputs:{x:t},backend:e,attrs:{perm:i}}));let l=I.getInnerMostAxes(1,a)[0];if(l!==a-1)throw new Error(`WebGL cumprod shader expects an inner-most axis=${t.shape.length-1} but got axis=${o}`);let u=c.shape[l],p=Yt({inputs:{x:c},backend:e});for(let m=0;m<=Math.ceil(Math.log2(u))-1;m++){let f=new Qc(r,c.shape,!1,s),d=[[m]],g=p;p=e.runWebGLProgram(f,[p],p.dtype,d),e.disposeIntermediateTensorInfo(g)}if(n){let m=new Qc(r,c.shape,n,s),f=p;p=e.runWebGLProgram(m,[p],p.dtype),e.disposeIntermediateTensorInfo(f)}if(i!=null){let m=I.getUndoAxesPermutation(i),f=Pt({inputs:{x:p},backend:e,attrs:{perm:m}});return e.disposeIntermediateTensorInfo(p),e.disposeIntermediateTensorInfo(c),f}return p}function NM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,exclusive:a,reverse:i}=o;return um(Ns.Prod,n,e,s,a,i)}var Jv={kernelName:js,backendName:"webgl",kernelFunc:NM};function TM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,exclusive:a,reverse:i}=o;return um(Ns.Sum,n,e,s,a,i)}var t1={kernelName:Xs,backendName:"webgl",kernelFunc:TM};function IM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,weights:s}=t,{size:a,binaryOutput:i}=o;if(n.shape.length===1){let c=e.readSync(n.dataId),l=e.readSync(s.dataId),u=Ip(c,l,s.dtype,s.shape,a);return e.makeTensorInfo([a],s.dtype,u)}else if(n.shape.length===2){let c=e.bufferSync(n),l=e.bufferSync(s),u=VT(c,l,a,i);return e.makeTensorInfo(u.shape,s.dtype,u.values)}throw new Error(`Error in denseBincount: input must be at most rank 2, but got rank${n.shape.length}.`)}var e1={kernelName:Zs,backendName:"webgl",kernelFunc:IM};var pm=class{constructor(t,e,o){this.variableNames=["x"],this.outputShape=[],this.outputShape=t,this.blockSize=e,this.dataFormat=o,this.userCode=`
    void main() {
      ivec4 coords = getOutputCoords();
      int b = coords[0];
      int h = ${this.getHeightCoordString()};
      int w = ${this.getWidthCoordString()};
      int d = ${this.getDepthCoordString()};

      int in_h = h / ${e};
      int offset_h = imod(h, ${e});
      int in_w = w / ${e};
      int offset_w = imod(w, ${e});
      int offset_d = (offset_h * ${e} + offset_w) *
        ${this.getOutputDepthSize()};
      int in_d = d + offset_d;

      float result = ${this.getInputSamplingString()};
      setOutput(result);
    }
  `}getHeightCoordString(){return this.dataFormat==="NHWC"?"coords[1]":"coords[2]"}getWidthCoordString(){return this.dataFormat==="NHWC"?"coords[2]":"coords[3]"}getDepthCoordString(){return this.dataFormat==="NHWC"?"coords[3]":"coords[1]"}getOutputDepthSize(){return this.dataFormat==="NHWC"?this.outputShape[3]:this.outputShape[1]}getInputSamplingString(){return this.dataFormat==="NHWC"?"getX(b, in_h, in_w, in_d)":"getX(b, in_d, in_h, in_w)"}};function vM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{blockSize:s,dataFormat:a}=o,i=n.shape[0],c=a==="NHWC"?n.shape[1]:n.shape[2],l=a==="NHWC"?n.shape[2]:n.shape[3],u=a==="NHWC"?n.shape[3]:n.shape[1],p=c*s,m=l*s,f=u/(s*s),d=a==="NHWC"?[i,p,m,f]:[i,f,p,m],g=new pm(d,s,a);return e.runWebGLProgram(g,[n],n.dtype)}var r1={kernelName:Qs,backendName:"webgl",kernelFunc:vM};var ji=class{constructor(t,e=!1,o=null,n=!1,s=!1){this.variableNames=["x","W"],this.customUniforms=[{name:"pads",type:"ivec2"},{name:"strides",type:"ivec2"},{name:"dilations",type:"ivec2"},{name:"inDims",type:"ivec2"}],this.outputShape=t.outShape,this.enableShapeUniforms=At(this.outputShape.length);let a=t.filterHeight,i=t.filterWidth,c=t.outChannels/t.inChannels,l="",u="";o&&(n?l=`float activation(float a) {
          float b = getPreluActivationWeightsAtOutCoords();
          ${o}
        }`:s?l=`float activation(float a) {
          float b = getLeakyreluAlphaAtOutCoords();
          ${o}
        }`:l=`
          float activation(float x) {
            ${o}
          }
        `,u="result = activation(result);");let p=e?"result += getBiasAtOutCoords();":"";e&&this.variableNames.push("bias"),n&&this.variableNames.push("preluActivationWeights"),s&&this.variableNames.push("leakyreluAlpha"),this.userCode=`
      ${l}

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords.x;
        ivec2 xRCCorner = coords.yz * strides - pads;
        int d2 = coords.w;
        int d1 = d2 / ${c};
        int q = d2 - d1 * ${c};

        int xRCorner = xRCCorner.x;
        int xCCorner = xRCCorner.y;

        // Convolve x(?, ?, d1) with w(:, :, d1, q) to get y(yR, yC, d2).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;
        // TO DO(dsmilkov): Flatten the two for loops and vec4 the operations.
        for (int wR = 0; wR < ${a}; wR++) {
          int xR = xRCorner + wR * dilations[0];

          if (xR < 0 || xR >= inDims[0]) {
            continue;
          }

          for (int wC = 0; wC < ${i}; wC++) {
            int xC = xCCorner + wC * dilations[1];

            if (xC < 0 || xC >= inDims[1]) {
              continue;
            }

            float xVal = getX(batch, xR, xC, d1);
            float wVal = getW(wR, wC, d1, q);
            dotProd += xVal * wVal;
          }
        }

        float result = dotProd;
        ${p}
        ${u}
        setOutput(result);
      }
    `}};var Xi=class{constructor(t,e=!1,o=null,n=!1,s=!1){this.variableNames=["x","W"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"pads",type:"ivec2"},{name:"strides",type:"ivec2"},{name:"dilations",type:"ivec2"},{name:"inDims",type:"ivec2"}],this.outputShape=t.outShape,this.enableShapeUniforms=At(this.outputShape.length);let a=t.outChannels/t.inChannels,i=t.padInfo.left,c=t.strideWidth,l=t.dilationWidth,u=t.filterHeight,p=t.filterWidth,m=p,f=`
      int xR; int xC; int xCOffset;
      vec4 wTexel; vec4 previous; vec4 final;`;for(let x=0;x<p;x++)f+=`
          vec4 xTexelC${x*2};
          int xTexelC${x*2}Ready;
          vec4 xTexelC${x*2+1};
          int xTexelC${x*2+1}Ready;
          vec4 xC${x};`;f+=`
    for (int r = 0; r < ${u}; r++) {
      `;for(let x=0;x<p;x++)f+=`
          xTexelC${x*2} = vec4(0.0);
          xTexelC${x*2}Ready = 0;
          xTexelC${x*2+1} = vec4(0.0);
          xTexelC${x*2+1}Ready = 0;
          xC${x} = vec4(0.0);`;f+=`
        xR = xRCorner + r * dilations[0];
        if (xR >=0 && xR < inDims[0]) {
      `;for(let x=0;x<(m+1)/2;x++){let b=x*2;if(f+=`
          xC = xCCorner + ${b*l};
          `,c===1){if(b<p&&(i%2===1?(f+=`
                xCOffset = xC + 1;
                if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${b}Ready == 0) {
                  xTexelC${b} = getX(batch, xR, xCOffset, d1);

                  // Need to manually clear unused channels in case
                  // we're reading from recycled texture.
                  if (xCOffset + 1 >= inDims[1]) {
                    xTexelC${b}.zw = vec2(0.0);
                  }
                  xTexelC${b}Ready = 1;
                }
              `,l===1&&b>0?f+=`
                xC${b} = vec4(xTexelC${b-2}.zw, xTexelC${b}.xy);
                `:f+=`
                  xCOffset = xC + 1 - 2;

                  if (xCOffset >= 0 && xCOffset < inDims[1]) {
                    previous = getX(batch, xR, xCOffset, d1);

                    // Need to manually clear unused channels in case
                    // we're reading from recycled texture.
                    if (xCOffset + 1 >= inDims[1]) {
                      previous.zw = vec2(0.0);
                    }

                    xC${b} = vec4(previous.zw, xTexelC${b}.xy);
                  } else {
                    xC${b} = vec4(0.0, 0.0, xTexelC${b}.xy);
                  }
                  `):f+=`
                if (xC >= 0 && xC < inDims[1] && xTexelC${b}Ready == 0) {
                  xTexelC${b} = getX(batch, xR, xC, d1);
                  if (xC + 1 >= inDims[1]) {
                    xTexelC${b}.zw = vec2(0.0);
                  }
                  xTexelC${b}Ready = 1;
                }

                xC${b} = xTexelC${b};
                `,b+1<p)){let N=i%2===0?y.nearestLargerEven(l):l;l%2===0&&i%2===1||l%2!==0&&i%2!==1?(f+=`
                  xCOffset = xC + imod(pads[1], 2) + ${N};

                  if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${b+1}Ready == 0) {
                    xTexelC${b+1} = getX(batch, xR, xCOffset, d1);

                    // Need to manually clear unused channels in case
                    // we're reading from recycled texture.
                    if (xCOffset + 1 >= inDims[1]) {
                      xTexelC${b+1}.zw = vec2(0.0);
                    }
                    xTexelC${b+1}Ready = 1;
                  }
                  `,l>1?f+=`
                    xCOffset -= 2;
                    if (xCOffset >= 0 && xCOffset < inDims[1]) {
                     previous = getX(batch, xR, xCOffset, d1);
                     xC${b+1} = vec4(previous.zw, xTexelC${b+1}.xy);
                    } else {
                     xC${b+1} = vec4(0.0, 0.0, xTexelC${b+1}.xy);
                    }
                    `:f+=`
                    xC${b+1} = vec4(xTexelC${b}.zw, xTexelC${b+1}.xy);
                    `):N===1?f+=`
                    xC${b+1} = xTexelC${b};
                    `:f+=`
                    xCOffset = xC + ${N};

                    if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${b+1}Ready == 0) {
                      xTexelC${b+1} = getX(batch, xR, xCOffset, d1);
                      if (xCOffset + 1 >= inDims[1]) {
                        xTexelC${b+1}.zw = vec2(0.0);
                      }
                      xTexelC${b+1}Ready = 1;
                    }

                    xC${b+1} = xTexelC${b+1};
                    `}}else b<p&&(i%2===1?(f+=`
                xCOffset = xC + 1 - strides[1];
                if(xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${b}Ready == 0) {
                  xTexelC${b} = getX(batch, xR, xCOffset, d1);
                  // Need to manually clear unused channels in case
                  // we're reading from recycled texture.
                  if (xCOffset + 1 >= inDims[1]) {
                    xTexelC${b}.zw = vec2(0.0);
                  }
                  xTexelC${b}Ready = 1;
                }

                if(xC + 1 >= 0 && xC + 1 < inDims[1] && xTexelC${b+1}Ready == 0) {
                  xTexelC${b+1} = getX(batch, xR, xC + 1, d1);
                  // Need to manually clear unused channels in case
                  // we're reading from recycled texture.
                  if (xC + 2 >= inDims[1]) {
                    xTexelC${b+1}.zw = vec2(0.0);
                  }
                  xTexelC${b+1}Ready = 1;
                }

                xC${b} = vec4(xTexelC${b}.zw, xTexelC${b+1}.zw);
              `,b+1<p&&(f+=`
                  final = vec4(0.0);
                  xCOffset = xC + 1 + strides[1];
                  if(xCOffset >= 0 && xCOffset < inDims[1]) {
                    final = getX(batch, xR, xCOffset, d1);
                  }
                  xC${b+1} = vec4(xTexelC${b+1}.xy, final.xy);
                `)):(f+=`
                if(xC >= 0 && xC < inDims[1] && xTexelC${b}Ready == 0) {
                  xTexelC${b} = getX(batch, xR, xC, d1);
                  if (xC + 1 >= inDims[1]) {
                    xTexelC${b}.zw = vec2(0.0);
                  }
                  xTexelC${b}Ready = 1;
                }

                xCOffset = xC + strides[1];
                if(xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${b+1}Ready == 0) {
                  xTexelC${b+1} = getX(batch, xR, xCOffset, d1);
                  if (xCOffset + 1 >= inDims[1]) {
                    xTexelC${b+1}.zw = vec2(0.);
                  }
                  xTexelC${b+1}Ready = 1;
                }

                xC${b} = vec4(
                  xTexelC${b}.xy, xTexelC${b+1}.xy);
              `,b+1<p&&(f+=`
                  xC${b+1} = vec4(xTexelC${b}.zw, xTexelC${b+1}.zw);
                `)));b<p&&(f+=`
            wTexel = getW(r, ${b}, d1, q);
            dotProd += xC${b} * vec4(wTexel.xz, wTexel.xz);
          `,b+1<p&&(f+=`
              wTexel = getW(r, ${b+1}, d1, q);
              dotProd += xC${b+1} * vec4(wTexel.xz, wTexel.xz);
            `))}f+=`
    }
  `,f+=`
      }
    `;let d="",g="";o&&(n?d=`vec4 activation(vec4 a) {
          vec4 b = getPreluActivationWeightsAtOutCoords();
          ${o}
        }`:s?d=`vec4 activation(vec4 a) {
          vec4 b = getLeakyreluAlphaAtOutCoords();
          ${o}
        }`:d=`vec4 activation(vec4 x) {
          ${o}
        }`,g="result = activation(result);");let h=e?"result += getBiasAtOutCoords();":"";e&&this.variableNames.push("bias"),n&&this.variableNames.push("preluActivationWeights"),s&&this.variableNames.push("leakyreluAlpha"),this.userCode=`
      ${d}

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords.x;
        ivec2 xRCCorner = coords.yz * strides - pads;
        int d2 = coords.w;
        int d1 = d2 / ${a};
        int q = d2 - d1 * ${a};
        int xRCorner = xRCCorner.x;
        int xCCorner = xRCCorner.y;

        //intialize dotProd with a small epsilon seems to reduce GPU accuracy loss.
        vec4 dotProd = vec4(0.000000000000001);

        ${f}

        vec4 result = dotProd - vec4(0.000000000000001);
        ${h}
        ${g}
        setOutput(result);
      }
    `}};function kM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s}=t,{strides:a,pad:i,dilations:c,dimRoundingMode:l}=o,u=c;u==null&&(u=[1,1]),y.assert(I.eitherStridesOrDilationsAreOne(a,u),()=>`Error in depthwiseConv2d: Either strides or dilations must be 1. Got strides ${a} and dilations '${u}'`);let p=I.computeConv2DInfo(n.shape,s.shape,a,u,i,l,!0),m;D().getBool("WEBGL_PACK_DEPTHWISECONV")&&p.strideWidth<=2&&p.outChannels/p.inChannels===1?m=new Xi(p):m=new ji(p);let f=[[p.padInfo.top,p.padInfo.left],[p.strideHeight,p.strideWidth],[p.dilationHeight,p.dilationWidth],[p.inHeight,p.inWidth]];return e.runWebGLProgram(m,[n,s],"float32",f)}var o1={kernelName:Js,backendName:"webgl",kernelFunc:kM};var mm=class{constructor(t){this.variableNames=["x","dy"],this.outputShape=t.filterShape;let e=t.strideHeight,o=t.strideWidth,n=t.padInfo.top,s=t.padInfo.left,a=t.outChannels/t.inChannels;this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int wR = coords.x;
        int wC = coords.y;
        int d1 = coords.z;
        int dm = coords.w;
        int d2 = d1 * ${a} + dm;

        float dotProd = 0.0;

        // TO DO: Vec4 over the batch size
        for (int b = 0; b < ${t.batchSize}; b++) {
          for (int yR = 0; yR < ${t.outHeight}; yR++) {
            int xR = wR + yR * ${e} - ${n};

            if (xR < 0 || xR >= ${t.inHeight}) {
              continue;
            }

            for (int yC = 0; yC < ${t.outWidth}; yC++) {
              int xC = wC + yC * ${o} - ${s};

              if (xC < 0 || xC >= ${t.inWidth}) {
                continue;
              }

              float dyValue = getDy(b, yR, yC, d2);
              float xValue = getX(b, xR, xC, d1);
              dotProd += (xValue * dyValue);
            }
          }
        }
        setOutput(dotProd);
      }
    `}},fm=class{constructor(t){this.variableNames=["dy","W"],this.outputShape=t.inShape;let e=t.filterHeight,o=t.filterWidth,n=t.strideHeight,s=t.strideWidth,a=e-1-t.padInfo.top,i=o-1-t.padInfo.left,c=t.outChannels/t.inChannels;this.userCode=`
      const ivec2 pads = ivec2(${a}, ${i});

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords[0];
        int d1 = coords[3];
        ivec2 dyCorner = coords.yz - pads;
        int dyRCorner = dyCorner.x;
        int dyCCorner = dyCorner.y;

        float dotProd = 0.0;

        for (int wR = 0; wR < ${e}; wR++) {
          float dyR = float(dyRCorner + wR) / ${n}.0;

          if (dyR < 0.0 || dyR >= ${t.outHeight}.0 || fract(dyR) > 0.0) {
            continue;
          }
          int idyR = int(dyR);

          int wRPerm = ${e} - 1 - wR;

          for (int wC = 0; wC < ${o}; wC++) {
            float dyC = float(dyCCorner + wC) / ${s}.0;

            if (dyC < 0.0 || dyC >= ${t.outWidth}.0 ||
                fract(dyC) > 0.0) {
              continue;
            }
            int idyC = int(dyC);

            int wCPerm = ${o} - 1 - wC;

            // TO DO: Vec4 over the channelMul
            for (int dm = 0; dm < ${c}; dm++) {
              int d2 = d1 * ${c} + dm;
              float xValue = getDy(batch, idyR, idyC, d2);
              float wValue = getW(wRPerm, wCPerm, d1, dm);
              dotProd += xValue * wValue;
            }
          }
        }
        setOutput(dotProd);
      }
    `}};function EM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,dy:s}=t,{strides:a,dilations:i,pad:c,dimRoundingMode:l,filterShape:u}=o,p=I.computeConv2DInfo(n.shape,u,a,i,c,l,!0),m=new mm(p);return e.runWebGLProgram(m,[n,s],"float32")}var n1={kernelName:ta,backendName:"webgl",kernelFunc:EM};function $M(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,filter:s}=t,{strides:a,dilations:i,pad:c,dimRoundingMode:l,inputShape:u}=o,p=I.computeConv2DInfo(u,s.shape,a,i,c,l,!0),m=new fm(p);return e.runWebGLProgram(m,[n,s],"float32")}var s1={kernelName:ea,backendName:"webgl",kernelFunc:$M};var dm=class{constructor(t){this.variableNames=["X"],this.outputShape=[t,t],this.userCode=`
      void main() {
          ivec2 coords = getOutputCoords();
          float val = coords[0] == coords[1] ? getX(coords[0]) : 0.0;
          setOutput(val);
      }
    `}};function RM(r){let{inputs:t,backend:e}=r,{x:o}=t,n=[...o.shape,...o.shape],s=y.sizeFromShape(o.shape),a=K({inputs:{x:o},backend:e,attrs:{shape:[s]}}),i=new dm(s),c=e.runWebGLProgram(i,[a],a.dtype),l=K({inputs:{x:c},backend:e,attrs:{shape:n}});return e.disposeIntermediateTensorInfo(a),e.disposeIntermediateTensorInfo(c),l}var a1={kernelName:ra,backendName:"webgl",kernelFunc:RM};var hm=class{constructor(t){this.variableNames=["x","W"],this.outputShape=t.outShape;let{inHeight:e,inWidth:o,padInfo:n,strideHeight:s,strideWidth:a,filterHeight:i,filterWidth:c,dilationHeight:l,dilationWidth:u}=t,{top:p,left:m}=n;this.userCode=`
      const ivec2 strides = ivec2(${s}, ${a});
      const ivec2 pads = ivec2(${p}, ${m});
      const float neg_infinity = -3.4e38;

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords.x;
        int d1 = coords.w;
        ivec2 outTopLeftCorner =
            coords.yz * strides - pads;
        int hBeg = outTopLeftCorner.x;
        int wBeg = outTopLeftCorner.y;

        float curVal = neg_infinity;
        for (int h = 0; h < ${i}; h++) {
          int hIn = hBeg + h * ${l};

          if (hIn >= 0 && hIn < ${e}) {
            for (int w = 0; w < ${c}; w++) {
              int wIn = wBeg + w * ${u};

              if (wIn >= 0 && wIn < ${o}) {
                float xVal = getX(batch, hIn, wIn, d1);
                float wVal = getW(h, w, d1);

                float val = xVal + wVal;
                if (val > curVal) {
                  curVal = val;
                }
              }
            }
          }
        }

        float result = curVal;
        setOutput(result);
      }
    `}};function AM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s}=t,{strides:a,pad:i,dilations:c}=o,l=I.computeDilation2DInfo(n.shape,s.shape,a,i,"NHWC",c),u,p=new hm(l);u=e.runWebGLProgram(p,[n,s],"float32");let m=K({inputs:{x:u},backend:e,attrs:{shape:l.outShape}});return e.disposeIntermediateTensorInfo(u),m}var i1={kernelName:oa,backendName:"webgl",kernelFunc:AM};function DM(r){let{inputs:t,backend:e,attrs:o}=r,{equation:n}=o,s=t,{allDims:a,summedDims:i,idDims:c}=I.decodeEinsumEquation(n,s.length);I.checkEinsumDimSizes(a.length,c,s);let{path:l,steps:u}=I.getEinsumComputePath(i,c),p=u.length,m=null,f=a.length,d=[];for(let g=0;g<p;++g){for(let h of u[g]){let{permutationIndices:x,expandDims:b}=I.getEinsumPermutation(f,c[h]),N;I.isIdentityPermutation(x)?N=s[h]:(N=Pt({inputs:{x:s[h]},backend:e,attrs:{perm:x}}),d.push(N));let w=N.shape.slice();for(let E=0;E<b.length;++E)w.splice(b[E],0,1);y.arraysEqual(N.shape,w)||(N=K({inputs:{x:N},backend:e,attrs:{shape:w}}),d.push(N)),m===null?m=N:(m=Yc({inputs:{a:N,b:m},backend:e}),d.push(m))}g<p-1&&(l[g]>=0&&(m=Cs({inputs:{x:m},backend:e,attrs:{axis:l[g]-(a.length-f),keepDims:!1}}),d.push(m)),f--)}for(let g of d)g!==m&&e.disposeIntermediateTensorInfo(g);return m}var c1={kernelName:na,backendName:"webgl",kernelFunc:DM};var _M="return (x >= 0.0) ? x : (exp(x) - 1.0);",FM=`
  vec4 result;

  result.r = (x.r >= 0.0) ? x.r : (exp(x.r) - 1.0);
  result.g = (x.g >= 0.0) ? x.g : (exp(x.g) - 1.0);
  result.b = (x.b >= 0.0) ? x.b : (exp(x.b) - 1.0);
  result.a = (x.a >= 0.0) ? x.a : (exp(x.a) - 1.0);

  return result;
`,OM=nt({opSnippet:_M,packedOpSnippet:FM}),l1={kernelName:"Elu",backendName:"webgl",kernelFunc:OM};var PM="return (b >= 0.0) ? a : a * (b + 1.0);",LM=`
  vec4 bGTEZero = vec4(greaterThanEqual(b, vec4(0.)));
  return (bGTEZero * a) + ((vec4(1.0) - bGTEZero) * (a * (b + vec4(1.0))));
`,BM=r=>{let{inputs:t,backend:e}=r,{dy:o,y:n}=t,s=D().getBool("WEBGL_PACK_BINARY_OPERATIONS")?new qe(LM,o.shape,n.shape):new Be(PM,o.shape,n.shape);return e.runWebGLProgram(s,[o,n],o.dtype)},u1={kernelName:pl,backendName:"webgl",kernelFunc:BM};var VM=`
  return vec4(equal(a, b));
`,MM="return float(a == b);",zM=Rt({opSnippet:MM,packedOpSnippet:VM,dtype:"bool",cpuKernelImpl:UT}),p1={kernelName:sn,backendName:"webgl",kernelFunc:zM};var WM=`
  // Error function is calculated approximately with elementary function.
  // See "Handbook of Mathematical Functions with Formulas,
  // Graphs, and Mathematical Tables", Abramowitz and Stegun.
  float p = ${I.ERF_P};
  float a1 = ${I.ERF_A1};
  float a2 = ${I.ERF_A2};
  float a3 = ${I.ERF_A3};
  float a4 = ${I.ERF_A4};
  float a5 = ${I.ERF_A5};

  float sign = sign(x);
  x = abs(x);
  float t = 1.0 / (1.0 + p * x);
  return sign * (1.0 - (((((a5*t + a4)*t) + a3)*t + a2)*t + a1)*t*exp(-x*x));
`,GM=nt({opSnippet:WM}),m1={kernelName:"Erf",backendName:"webgl",kernelFunc:GM};var UM=hr+`
  return exp(x);
`,HM=`
  vec4 result = exp(x);
  bvec4 isNaN = isnan(x);
  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,Yh=nt({opSnippet:UM,packedOpSnippet:HM,cpuKernelImpl:HT,dtype:"float32"}),f1={kernelName:"Exp",backendName:"webgl",kernelFunc:Yh};function gm(r){let{inputs:t,attrs:e,backend:o}=r,{dim:n}=e,{input:s}=t,a=s.shape.length,i=s.shape.slice(),c=n;return n<0&&(y.assert(-(a+1)<=n,()=>`Axis must be in the interval [${-(a+1)}, ${a}]`),c=a+n+1),i.splice(c,0,1),K({inputs:{x:s},backend:o,attrs:{shape:i}})}var d1={kernelName:sa,backendName:"webgl",kernelFunc:gm};var h1="return exp(x) - 1.0;",KM=nt({opSnippet:h1,packedOpSnippet:h1,cpuKernelImpl:KT}),g1={kernelName:an,backendName:"webgl",kernelFunc:KM};var Jc=class{constructor(t,e,o){this.variableNames=["real","imag"];let n=e[1];this.outputShape=e;let s=o?`2.0 * ${Math.PI}`:`-2.0 * ${Math.PI}`,a=o?`${n}.0`:"1.0",i;if(t==="real")i="return real * expR - imag * expI;";else if(t==="imag")i="return real * expI + imag * expR;";else throw new Error(`FFT component must be either "real" or "imag", got ${t}.`);this.userCode=`
      const float exponentMultiplier = ${s};

      float unaryOpComplex(float real, float expR, float imag, float expI) {
        ${i}
      }

      float mulMatDFT(int batch, int index) {
        float indexRatio = float(index) / float(${n});
        float exponentMultiplierTimesIndexRatio =
            exponentMultiplier * indexRatio;

        float result = 0.0;

        for (int i = 0; i < ${n}; i++) {
          // x = (-2|2 * PI / N) * index * i;
          float x = exponentMultiplierTimesIndexRatio * float(i);
          float expR = cos(x);
          float expI = sin(x);
          float real = getReal(batch, i);
          float imag = getImag(batch, i);

          result +=
              unaryOpComplex(real, expR, imag, expI) / ${a};
        }

        return result;
      }

      void main() {
        ivec2 coords = getOutputCoords();
        setOutput(mulMatDFT(coords[0], coords[1]));
      }
    `}};function xm(r,t,e){let o=e.texData.get(r.dataId),n=y.sizeFromShape(r.shape),s=r.shape[r.shape.length-1],a=n/s,i=K({inputs:{x:r},backend:e,attrs:{shape:[a,s]}}),c=i.shape,l=new Jc("real",c,t),u=new Jc("imag",c,t),p=[{dataId:o.complexTensorInfos.real.dataId,dtype:o.complexTensorInfos.real.dtype,shape:c},{dataId:o.complexTensorInfos.imag.dataId,dtype:o.complexTensorInfos.imag.dtype,shape:c}],m=e.runWebGLProgram(l,p,"float32"),f=e.runWebGLProgram(u,p,"float32"),d=Ve({inputs:{real:m,imag:f},backend:e});e.disposeIntermediateTensorInfo(m),e.disposeIntermediateTensorInfo(f);let g=K({inputs:{x:d},backend:e,attrs:{shape:r.shape}});return e.disposeIntermediateTensorInfo(i),e.disposeIntermediateTensorInfo(d),g}function qM(r){let{inputs:t,backend:e}=r,{input:o}=t;return xm(o,!1,e)}var x1={kernelName:"FFT",backendName:"webgl",kernelFunc:qM};var ym=class{constructor(t,e){this.outputShape=[],this.customUniforms=[{name:"value",type:"float"}],this.variableNames=["x"],this.outputShape=t,this.userCode=`
      void main() {
        // Input can be obtained from uniform value.
        setOutput(value);
      }
    `}};function co(r){let{backend:t,attrs:e}=r,{shape:o,value:n}=e,{dtype:s}=e;if(s=s||y.inferDtype(n),s==="string"){let a=y.getArrayFromDType(s,y.sizeFromShape(o));return a.fill(n),t.makeTensorInfo(o,s,a)}else{let a=new ym(o,n),i=[[n]];return t.runWebGLProgram(a,[],s,i)}}var y1={kernelName:aa,backendName:"webgl",kernelFunc:co};var bm=class{constructor(t){this.variableNames=["Image"],this.outputShape=[];let e=t[2];this.outputShape=t,this.userCode=`
        void main() {
          ivec4 coords = getOutputCoords();
          int x = coords[2];

          int coordX = ${e} - x - 1;
          float outputValue;
          if(coordX >= 0 && coordX < ${e}) {
            outputValue = getImage(coords[0], coords[1], coordX, coords[3]);
          } else {
            outputValue = getImage(coords[0], coords[1], coords[2], coords[3]);
          }
          setOutput(outputValue);
        }
    `}};var b1={kernelName:ia,backendName:"webgl",kernelFunc:({inputs:r,backend:t})=>{let{image:e}=r,o=t,n=new bm(e.shape);return o.runWebGLProgram(n,[e],e.dtype)}};var C1="return floor(x);",jM=nt({opSnippet:C1,packedOpSnippet:C1,cpuKernelImpl:qT}),S1={kernelName:cn,backendName:"webgl",kernelFunc:jM};var XM=`
  float s = sign(a) * sign(b);
  int ia = round(a);
  int ib = round(b);
  if (ib != 0) {
    // Windows (D3D) wants guaranteed non-zero int division at compile-time.
    return float(idiv(ia, ib, s));
  } else {
    return NAN;
  }
`,YM=`
  ivec4 ia = round(a);
  ivec4 ib = round(b);
  bvec4 cond = notEqual(ib, ivec4(0));
  ivec4 result = ivec4(0);
  vec4 s = sign(a) * sign(b);

  // Windows (D3D) wants guaranteed non-zero int division at compile-time.
  if (cond[0]) {
    result[0] = idiv(ia[0], ib[0], s[0]);
  }
  if (cond[1]) {
    result[1] = idiv(ia[1], ib[1], s[1]);
  }
  if (cond[2]) {
    result[2] = idiv(ia[2], ib[2], s[2]);
  }
  if (cond[3]) {
    result[3] = idiv(ia[3], ib[3], s[3]);
  }
  return vec4(result);
`,ZM=Rt({opSnippet:XM,packedOpSnippet:YM,dtype:"int32"}),w1={kernelName:ln,backendName:"webgl",kernelFunc:ZM};var Cm=class{constructor(t){this.variableNames=["A"];let e=Wt(),[o,n]=t;this.outputShape=t,this.userCode=`
      void main() {
        ivec3 coords = getOutputCoords();
        int texR = coords[0];
        int texC = coords[1];
        int depth = coords[2];
        vec2 uv = (vec2(texC, texR) + halfCR) / vec2(${n}.0, ${o}.0);

        vec4 values = ${e.texture2D}(A, uv);
        float value;
        if (depth == 0) {
          value = values.r;
        } else if (depth == 1) {
          value = values.g;
        } else if (depth == 2) {
          value = values.b;
        } else if (depth == 3) {
          value = values.a;
        }

        setOutput(floor(value * 255.0 + 0.5));
      }
    `}};var Sm=class{constructor(t){this.variableNames=["A"],this.packedInputs=!1,this.packedOutput=!0;let e=Wt(),[o,n]=t;this.outputShape=t,this.userCode=`
      void main() {
        ivec3 coords = getOutputCoords();
        int texR = coords[0];
        int texC = coords[1];
        int depth = coords[2];

        vec4 result = vec4(0.);

        for(int row=0; row<=1; row++) {
          for(int col=0; col<=1; col++) {
            texC = coords[1] + row;
            depth = coords[2] + col;

            vec2 uv = (vec2(texC, texR) + halfCR) /
                       vec2(${n}.0, ${o}.0);
            vec4 values = ${e.texture2D}(A, uv);
            float value;
            if (depth == 0) {
              value = values.r;
            } else if (depth == 1) {
              value = values.g;
            } else if (depth == 2) {
              value = values.b;
            } else if (depth == 3) {
              value = values.a;
            }

            result[row * 2 + col] = floor(value * 255.0 + 0.5);
          }
        }

        ${e.output} = result;
      }
    `}};var N1={kernelName:Lg,backendName:"webgl",kernelFunc:QM},Yi,Zh=D().getBool("CANVAS2D_WILL_READ_FREQUENTLY_FOR_GPU");function QM(r){let{inputs:t,backend:e,attrs:o}=r,{pixels:n}=t,{numChannels:s}=o,a=typeof HTMLVideoElement<"u"&&n instanceof HTMLVideoElement,i=typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement,[c,l]=a?[n.videoWidth,n.videoHeight]:[n.width,n.height],u=[l,c],p=[l,c,s];if(i||a){let g=D().getBool("CANVAS2D_WILL_READ_FREQUENTLY_FOR_GPU");(Yi==null||g!==Zh)&&(Zh=g,Yi=document.createElement("canvas").getContext("2d",{willReadFrequently:Zh})),Yi.canvas.width=c,Yi.canvas.height=l,Yi.drawImage(n,0,0,c,l),n=Yi.canvas}let m=e.makeTensorInfo(u,"int32");e.texData.get(m.dataId).usage=Se.PIXELS,e.gpgpu.uploadPixelDataToTexture(e.getTexture(m.dataId),n);let f=D().getBool("WEBGL_PACK")?new Sm(p):new Cm(p),d=e.runWebGLProgram(f,[m],"int32");return e.disposeData(m.dataId),d}function JM(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s,bias:a,preluActivationWeights:i}=t,{strides:c,pad:l,dataFormat:u,dilations:p,dimRoundingMode:m,activation:f,leakyreluAlpha:d}=o,g=I.convertConv2DDataFormat(u),h=I.computeConv2DInfo(n.shape,s.shape,c,p,l,m,!1,g),x,b=[],N=a!=null,w=i!=null,E=f==="leakyrelu",$=()=>{let A=[n,s],_=(F,O)=>{if(O==="NCHW"&&F.shape.length===1&&F.shape[0]!==1){let L=K({inputs:{x:F},backend:e,attrs:{shape:[F.shape[0],1,1]}});return b.push(L),L}return F};if(N&&A.push(_(a,u)),w&&A.push(_(i,u)),E){let F=e.makeTensorInfo([],"float32",y.createScalarValue(d,"float32"));A.push(F),b.push(F)}return A};if(h.filterHeight===1&&h.filterWidth===1&&h.dilationHeight===1&&h.dilationWidth===1&&h.strideHeight===1&&h.strideWidth===1&&(h.padInfo.type==="SAME"||h.padInfo.type==="VALID"))x=rm({x:n,filter:s,convInfo:h,backend:e,bias:a,activation:f,preluActivationWeights:i,leakyreluAlpha:d});else if(h.strideWidth<=2&&g==="channelsLast"&&D().getBool("WEBGL_EXP_CONV")){let A=f?ao(f,!0):null,_=new qi(h,N,A,w,E),F=[[h.padInfo.top,h.padInfo.left],[h.strideHeight,h.strideWidth],[h.dilationHeight,h.dilationWidth],[h.inHeight,h.inWidth]],O=$();x=e.runWebGLProgram(_,O,"float32",F)}else if(D().getBool("WEBGL_CONV_IM2COL"))x=om({x:n,filter:s,convInfo:h,backend:e,bias:a,activation:f,preluActivationWeights:i,leakyreluAlpha:d});else{let A=f?ao(f,!1):null,_=new Ki(h,N,A,w,E),F=$();x=e.runWebGLProgram(_,F,"float32")}let R=K({inputs:{x},backend:e,attrs:{shape:h.outShape}});return b.push(x),b.forEach(A=>e.disposeIntermediateTensorInfo(A)),R}var T1={kernelName:zn,backendName:"webgl",kernelFunc:JM};function tz(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,filter:s,bias:a,preluActivationWeights:i}=t,{strides:c,pad:l,dilations:u,dimRoundingMode:p,activation:m,leakyreluAlpha:f}=o,d=[],g=u;g==null&&(g=[1,1]),y.assert(I.eitherStridesOrDilationsAreOne(c,g),()=>`Error in depthwiseConv2d: Either strides or dilations must be 1. Got strides ${c} and dilations '${g}'`);let h=I.computeConv2DInfo(n.shape,s.shape,c,g,l,p,!0),x=D().getBool("WEBGL_PACK_DEPTHWISECONV")&&h.strideWidth<=2&&h.outChannels/h.inChannels===1,b=m?ao(m,x):null,N=[n,s],w=a!=null,E=i!=null,$=m==="leakyrelu";if(w&&N.push(a),E&&N.push(i),$){let F=e.makeTensorInfo([],"float32",y.createScalarValue(f,"float32"));N.push(F),d.push(F)}let R;x?R=new Xi(h,w,b,E,$):R=new ji(h,w,b,E,$);let A=[[h.padInfo.top,h.padInfo.left],[h.strideHeight,h.strideWidth],[h.dilationHeight,h.dilationWidth],[h.inHeight,h.inWidth]],_=e.runWebGLProgram(R,N,"float32",A);return d.forEach(F=>e.disposeIntermediateTensorInfo(F)),_}var I1={kernelName:Wn,backendName:"webgl",kernelFunc:tz};var wm=class{constructor(t,e,o,n){this.sliceDim=t,this.strides=e,this.paramsShape=n,this.variableNames=["x","indices"],this.outputShape=o;let s=mt(o.length),a=`
    int index;`;for(let i=0;i<this.sliceDim;i++)a+=`
          index = round(getIndices(coords[0], ${i}));
          out_of_bounds = out_of_bounds || index < 0;
          out_of_bounds = out_of_bounds || index >= ${this.paramsShape[i]};
          flattenIndex += index * ${this.strides[i]};`;this.userCode=`
         void main() {
          ${s} coords = getOutputCoords();
          int flattenIndex = 0;
          bool out_of_bounds = false;

          ${a}

          setOutput(out_of_bounds ? 0.0 : getX(flattenIndex, coords[1]));
        }
      `}};function ez(r){let{inputs:t,backend:e}=r,{params:o,indices:n}=t,s=n.shape,a=s[s.length-1],i=y.sizeFromShape(o.shape),[c,l,u,p]=I.prepareAndValidate(o,n),m=K({inputs:{x:n},backend:e,attrs:{shape:[l,a]}}),f=K({inputs:{x:o},backend:e,attrs:{shape:[y.sizeFromShape(o.shape)/u,u]}});if(e.shouldExecuteOnCPU([o,n])||o.dtype==="string"){let x=e.readSync(n.dataId),b=e.bufferSync(o),N=jT(x,b,o.dtype,l,a,u,p,o.shape,i);return e.makeTensorInfo(c,o.dtype,N.values)}let d=new wm(a,p,[l,u],o.shape),g=e.runWebGLProgram(d,[f,m],f.dtype),h=K({inputs:{x:g},backend:e,attrs:{shape:c}});return e.disposeIntermediateTensorInfo(m),e.disposeIntermediateTensorInfo(f),e.disposeIntermediateTensorInfo(g),h}var v1={kernelName:ua,backendName:"webgl",kernelFunc:ez};var Nm=class{constructor(t,e){this.variableNames=["A","indices"],this.outputShape=e,this.rank=e.length;let o=mt(this.rank),n=rz(t,2);this.userCode=`
      void main() {
        ${o} resRC = getOutputCoords();
        int index = int(getIndices(resRC.x, resRC.z));
        float inBounds = (index >= 0) && (index < ${t[2]}) ? 1.0 : 0.0;
        setOutput(inBounds * getA(${n}));
      }
    `}};function rz(r,t){let e=["resRC.x","resRC.y","resRC.z","resRC.w"],o=[];for(let n=0;n<r.length;n++)n===2?o.push("index"):o.push(`${e[n]}`);return o.join()}function Qh(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,indices:s}=t,{axis:a,batchDims:i}=o,c=y.parseAxisParam(a,n.shape)[0];if(D().get("DEBUG")){let b=e.readSync(s.dataId),N=n.shape[c];for(let w=0;w<b.length;++w){let E=b[w];y.assert(E<=N-1&&E>=0,()=>`GatherV2: the index value ${E} is not in [0, ${N-1}]`)}}let l=I.segment_util.collectGatherOpShapeInfo(n,s,c,i),u=y.sizeFromShape(s.shape),p=[],m=K({inputs:{x:n},backend:e,attrs:{shape:[l.batchSize,l.outerSize,l.dimSize,l.sliceSize]}}),f=K({inputs:{x:s},backend:e,attrs:{shape:[l.batchSize,u/l.batchSize]}});p.push(m),p.push(f);let d=[l.batchSize,l.outerSize,u/l.batchSize,l.sliceSize];if(e.shouldExecuteOnCPU([n,s])||n.dtype==="string"){let b=e.bufferSync(f),N=e.bufferSync(m),w=XT(N,b,d);return p.forEach(E=>e.disposeIntermediateTensorInfo(E)),e.makeTensorInfo(l.outputShape,w.dtype,w.values)}let g=new Nm(m.shape,d),h=e.runWebGLProgram(g,[m,f],m.dtype);p.push(h);let x=K({inputs:{x:h},backend:e,attrs:{shape:l.outputShape}});return p.forEach(b=>e.disposeIntermediateTensorInfo(b)),x}var k1={kernelName:la,backendName:"webgl",kernelFunc:Qh};var oz="return float(a > b);",nz=`
  return vec4(greaterThan(a, b));
`,sz=Rt({opSnippet:oz,packedOpSnippet:nz,cpuKernelImpl:YT,dtype:"bool"}),E1={kernelName:un,backendName:"webgl",kernelFunc:sz};var az="return float(a >= b);",iz=`
  return vec4(greaterThanEqual(a, b));
`,cz=Rt({opSnippet:az,packedOpSnippet:iz,dtype:"bool",cpuKernelImpl:ZT}),$1={kernelName:pn,backendName:"webgl",kernelFunc:cz};function lz(r){let{inputs:t,backend:e}=r,{input:o}=t;return xm(o,!0,e)}var R1={kernelName:pa,backendName:"webgl",kernelFunc:lz};var uz="return float(!isnan(x) && !isinf(x));",pz=nt({opSnippet:uz,dtype:"bool"}),A1={kernelName:mn,backendName:"webgl",kernelFunc:pz};var mz="return float(isinf(x));",fz=nt({opSnippet:mz,dtype:"bool"}),D1={kernelName:fn,backendName:"webgl",kernelFunc:fz};var dz="return float(isnan(x));",hz=nt({opSnippet:dz,dtype:"bool"}),_1={kernelName:dn,backendName:"webgl",kernelFunc:hz};var gz="return float(a < b);",xz=`
  return vec4(lessThan(a, b));
`,yz=Rt({opSnippet:gz,packedOpSnippet:xz,cpuKernelImpl:QT,dtype:"bool"}),F1={kernelName:hn,backendName:"webgl",kernelFunc:yz};var bz="return float(a <= b);",Cz=`
  return vec4(lessThanEqual(a, b));
`,Sz=Rt({opSnippet:bz,packedOpSnippet:Cz,cpuKernelImpl:JT,dtype:"bool"}),O1={kernelName:gn,backendName:"webgl",kernelFunc:Sz};function wz(r){let{backend:t,attrs:e}=r,{start:o,stop:n,num:s}=e,a=tI(o,n,s);return t.makeTensorInfo([a.length],"float32",a)}var P1={kernelName:da,backendName:"webgl",kernelFunc:wz};var Nz=hr+`
  return x < 0.0 ? 0./0. : log(x);
`,Tz=`
  vec4 result = log(x);
  bvec4 isNaN = isnan(x);
  result.r = isNaN.r ? x.r : (x.r < 0.0 ? 0./0. : result.r);
  result.g = isNaN.g ? x.g : (x.g < 0.0 ? 0./0. : result.g);
  result.b = isNaN.b ? x.b : (x.b < 0.0 ? 0./0. : result.b);
  result.a = isNaN.a ? x.a : (x.a < 0.0 ? 0./0. : result.a);
  return result;
`,Iz=nt({opSnippet:Nz,packedOpSnippet:Tz,cpuKernelImpl:eI}),L1={kernelName:"Log",backendName:"webgl",kernelFunc:Iz};var vz=hr+`
  return log(1.0 + x);
`,kz=nt({opSnippet:vz}),B1={kernelName:xn,backendName:"webgl",kernelFunc:kz};var Ez="return float(a >= 1.0 && b >= 1.0);",$z=`
  return vec4(
    vec4(greaterThanEqual(a, vec4(1.0))) *
    vec4(greaterThanEqual(b, vec4(1.0))));
`,Rz=Rt({opSnippet:Ez,packedOpSnippet:$z,dtype:"bool"}),V1={kernelName:yn,backendName:"webgl",kernelFunc:Rz};var Az="return float(!(x >= 1.0));",Dz=nt({opSnippet:Az}),M1={kernelName:bn,backendName:"webgl",kernelFunc:Dz};var _z="return float(a >= 1.0 || b >= 1.0);",Fz=`
  return min(
    vec4(greaterThanEqual(a, vec4(1.0))) +
    vec4(greaterThanEqual(b, vec4(1.0))),
    vec4(1.0));
`,Oz=Rt({opSnippet:_z,packedOpSnippet:Fz,dtype:"bool"}),z1={kernelName:Cn,backendName:"webgl",kernelFunc:Oz};var Tm=class{constructor(t,e,o,n,s){this.variableNames=["x"],this.outputShape=[];let a=e,i=t[3]-1;this.outputShape=t;let c,l=`float(${o}) + float(${n}) * sum`;s===.5?c=`inversesqrt(${l})`:s===1?c=`1.0/(${l})`:c=`exp(log(${l}) * float(-${s}));`,this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int r = coords[1];
        int c = coords[2];
        int d = coords[3];
        float x = getX(b, r, c, d);
        float sum = 0.0;
        for (int j = -${a}; j <= ${a}; j++) {
          int idx = d + j;
          if (idx >= 0 && idx <=  ${i}) {
            float z = getX(b, r, c, idx);
            sum += z * z;
          }
        }
        float val = x * ${c};
        setOutput(val);
      }
    `}};var Im=class{constructor(t,e,o,n,s){this.variableNames=["x"],this.outputShape=[],this.packedInputs=!0,this.packedOutput=!0;let a=e,i=t[3]-1;this.outputShape=t;let c,l=`float(${o}) + float(${n}) * sum`;s===.5?c=`inversesqrt(${l})`:s===1?c=`1.0/(${l})`:c=`exp(log(${l}) * float(-${s}));`,this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords.x;
        int r = coords.y;
        int c = coords.z;
        int d = coords.w;

        bool hasNextCol = d < ${this.outputShape[3]};
        bool hasNextRow = c < ${this.outputShape[2]};

        vec4 sum = vec4(0.);
        vec4 xFragAtOutputCoords = getX(b, r, c, d);

        vec4 xAtOutputCoords = vec4(
          getChannel(xFragAtOutputCoords, vec2(c, d)),
          hasNextCol ?
            getChannel(xFragAtOutputCoords, vec2(c, d + 1)) : 0.0,
          hasNextRow ?
            getChannel(xFragAtOutputCoords , vec2(c + 1, d)) : 0.0,
          (hasNextRow && hasNextCol) ?
            getChannel(xFragAtOutputCoords, vec2(c + 1, d + 1)) : 0.0
        );

        int firstChannel = d - ${a};
        vec2 cache = vec2(0.);
        if(firstChannel >= 0){
          vec4 firstChannelFrag = getX(b, r, c, firstChannel);
          cache.x = getChannel(firstChannelFrag, vec2(c, firstChannel));
            if(hasNextRow){
              cache.y = getChannel(firstChannelFrag, vec2(c + 1, firstChannel));
            }
        }

        ivec2 depth = ivec2(d, d + 1);
        for (int j = - ${a}; j <= ${a}; j++) {
          ivec2 idx = depth + j;
          bvec2 aboveLowerBound = greaterThanEqual(idx, ivec2(0));
          bvec2 belowUpperBound = lessThanEqual(idx, ivec2(${i}));

          bool depthInRange = aboveLowerBound.x && belowUpperBound.x;
          bool depthPlusOneInRange = aboveLowerBound.y && belowUpperBound.y;

          if(depthInRange || depthPlusOneInRange){
            vec4 z = vec4(0.);
            vec4 xFragAtCurrentDepth;
            z.xz = cache.xy;
            if(depthPlusOneInRange && hasNextCol){
              xFragAtCurrentDepth = idx.y != d ?
                getX(b, r, c, idx.y) : xFragAtOutputCoords;
              z.y = getChannel(xFragAtCurrentDepth, vec2(c, idx.y));
              if(hasNextRow){
                z.w = getChannel(xFragAtCurrentDepth, vec2(c + 1, idx.y));
              }
            }
            cache.xy = z.yw;
            sum += z * z;
          }
        }
        vec4 result = xAtOutputCoords * ${c};
        setOutput(result);
      }
    `}};var Pz=r=>{let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{depthRadius:s,bias:a,alpha:i,beta:c}=o,l=D().getBool("WEBGL_PACK_NORMALIZATION")?new Im(n.shape,s,a,i,c):new Tm(n.shape,s,a,i,c);return e.runWebGLProgram(l,[n],n.dtype)},W1={kernelName:"LRN",backendName:"webgl",kernelFunc:Pz};var vm=class{constructor(t,e,o,n,s){this.variableNames=["inputImage","outputImage","dy"],this.outputShape=[],this.outputShape=t,this.depth=t[3],this.depthRadius=e,this.bias=o,this.alpha=n,this.beta=s,this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int r = coords[1];
        int c = coords[2];

        float result = 0.0;
        for (int d = 0; d < ${this.depth}; ++d) {
          int depthBegin = int(max(0.0, float(d - ${e})));
          int depthEnd = int(min(float(${this.depth}),
              float(d + ${e} + 1)));

          const int MIN_DEPTH_BEGIN = 0;
          const int MAX_DEPTH_END = ${this.depth};

          float norm = 0.0;
          for (int k = MIN_DEPTH_BEGIN; k < MAX_DEPTH_END; ++k) {
            if (k < depthBegin){
              continue;
            }
            else if (k >= depthBegin && k < depthEnd) {
              norm += getInputImage(b, r, c, k) * getInputImage(b, r, c, k);
            }
            else {
              break;
            }
          }

          norm = float(${n}) * norm + float(${o});

          for(int k = MIN_DEPTH_BEGIN; k < MAX_DEPTH_END; ++k){
            if (k < depthBegin){
              continue;
            }
            else if (k >= depthBegin && k < depthEnd){
              float dyi = -2.0 * float(${n})
                * float(${s})
                * getInputImage(b, r, c, k) * getOutputImage(b, r, c, d)
                / norm;
              if (k == d) {
                dyi += pow(norm, -1.0 * ${s});
              }
              if (k == coords[3]) {
                dyi *= getDy(b, r, c, d);
                result += dyi;
              }
            }
            else {
              break;
            }
          }
      }
      setOutput(result);
      }
    `}};var Lz=r=>{let{inputs:t,backend:e,attrs:o}=r,{x:n,y:s,dy:a}=t,{depthRadius:i,bias:c,alpha:l,beta:u}=o,p=new vm(n.shape,i,c,l,u);return e.runWebGLProgram(p,[n,s,a],n.dtype)},G1={kernelName:ml,backendName:"webgl",kernelFunc:Lz};function U1(r,t,e,o){let n=y.sizeFromShape(t),a=y.sizeFromShape(r.shape)/n,i=K({inputs:{x:r},attrs:{shape:[a,n]},backend:o}),c=Xe(i,r.dtype,"max",o),l=K({inputs:{x:c},attrs:{shape:e},backend:o});return o.disposeIntermediateTensorInfo(i),o.disposeIntermediateTensorInfo(c),l}function Jh(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{reductionIndices:s,keepDims:a}=o,i=n.shape.length,c=y.parseAxisParam(s,n.shape),l=c,u=I.getAxesPermutation(l,i),p=u!=null,m=e.shouldExecuteOnCPU([n]),f=n;if(p){if(m){let N=e.texData.get(f.dataId).values,w=new Array(i);for(let R=0;R<w.length;R++)w[R]=n.shape[u[R]];let E=bs(N,n.shape,n.dtype,u,w);f=e.makeTensorInfo(w,n.dtype);let $=e.texData.get(f.dataId);$.values=E}else f=Bo(n,u,e);l=I.getInnerMostAxes(l.length,i)}I.assertAxesAreInnerMostDims("max",l,i);let[d,g]=I.computeOutAndReduceShapes(f.shape,l),h=d;a&&(h=I.expandShapeToKeepDim(d,c));let x;if(m){let N=e.texData.get(f.dataId).values,w=rI(N,y.sizeFromShape(g),h,n.dtype);x=e.makeTensorInfo(h,n.dtype);let E=e.texData.get(x.dataId);E.values=w}else x=U1(f,g,h,e);return p&&e.disposeIntermediateTensorInfo(f),x}var H1={kernelName:"Max",backendName:"webgl",kernelFunc:Jh};var Bz=Gi+`
  return max(a, b);
`,Vz=`
  vec4 result = vec4(max(a, b));
  bvec4 isNaNA = isnan(a);
  bvec4 isNaNB = isnan(b);
  bvec4 isNaN = bvec4(isNaNA.x || isNaNB.x, isNaNA.y || isNaNB.y, isNaNA.z || isNaNB.z, isNaNA.w || isNaNB.w);
  `+je+`
  return result;
`,Mz=Rt({opSnippet:Bz,packedOpSnippet:Vz,cpuKernelImpl:oI}),K1={kernelName:Sn,backendName:"webgl",kernelFunc:Mz};function zz(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t;Gr(n,"maxPool");let{filterSize:s,strides:a,pad:i,dimRoundingMode:c}=o,l=1;y.assert(I.eitherStridesOrDilationsAreOne(a,l),()=>`Error in maxPool: Either strides or dilations must be 1. Got strides ${a} and dilations '${l}'`);let u=I.computePool2DInfo(n.shape,s,a,l,i,c);if(u.filterWidth===1&&u.filterHeight===1&&y.arraysEqual(u.inShape,u.outShape))return Yt({inputs:{x:n},backend:e});let p=new Nr(u,"max",!1);return e.runWebGLProgram(p,[n],n.dtype)}var q1={kernelName:ha,backendName:"webgl",kernelFunc:zz};function Wz(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{filterSize:s,strides:a,pad:i,dataFormat:c,dimRoundingMode:l}=o,u=[1,1,1],p=I.computePool3DInfo(n.shape,s,a,u,i,l,c),m=new Vo(p,"max",!1);return e.runWebGLProgram(m,[n],n.dtype)}var j1={kernelName:ga,backendName:"webgl",kernelFunc:Wz};var km=class{constructor(t){this.variableNames=["dy","maxPos"],this.outputShape=t.inShape;let e=t.strideHeight,o=t.strideWidth,n=t.dilationHeight,s=t.effectiveFilterHeight,a=t.effectiveFilterWidth,i=s-1-t.padInfo.top,c=a-1-t.padInfo.left,l=s*a-1;this.userCode=`
      const ivec2 pads = ivec2(${i}, ${c});

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];

        ivec2 dyRCCorner = coords.yz - pads;
        int dyRCorner = dyRCCorner.x;
        int dyCCorner = dyRCCorner.y;

        // Convolve dy(?, ?, d) with pos mask(:, :, d) to get dx(xR, xC, d).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;
        for (int wR = 0; wR < ${s};
          wR += ${n}) {
          float dyR = float(dyRCorner + wR) / ${e}.0;

          if (dyR < 0.0 || dyR >= ${t.outHeight}.0 || fract(dyR) > 0.0) {
            continue;
          }
          int idyR = int(dyR);

          for (int wC = 0; wC < ${a}; wC++) {
            float dyC = float(dyCCorner + wC) / ${o}.0;

            if (dyC < 0.0 || dyC >= ${t.outWidth}.0 ||
                fract(dyC) > 0.0) {
              continue;
            }
            int idyC = int(dyC);

            float dyValue = getDy(b, idyR, idyC, d);
            int maxPosValue = ${l} - int(getMaxPos(b, idyR, idyC, d));

            // Get the current value, check it against the value from the
            // position matrix.
            int curPosValue = wR * ${a} + wC;
            float mask = float(maxPosValue == curPosValue ? 1.0 : 0.0);

            dotProd += dyValue * mask;
          }
        }
        setOutput(dotProd);
      }
    `}},Em=class{constructor(t){this.variableNames=["dy","maxPos"],this.outputShape=t.inShape;let e=t.strideDepth,o=t.strideHeight,n=t.strideWidth,s=t.dilationDepth,a=t.dilationHeight,i=t.dilationWidth,c=t.effectiveFilterDepth,l=t.effectiveFilterHeight,u=t.effectiveFilterWidth,p=c-1-t.padInfo.front,m=l-1-t.padInfo.top,f=u-1-t.padInfo.left,d=c*l*u-1;this.userCode=`
      const ivec3 pads = ivec3(${p}, ${m}, ${f});

      void main() {
        ivec5 coords = getOutputCoords();
        int batch = coords.x;
        int ch = coords.u;

        ivec3 dyCorner = ivec3(coords.y, coords.z, coords.w) - pads;
        int dyDCorner = dyCorner.x;
        int dyRCorner = dyCorner.y;
        int dyCCorner = dyCorner.z;

        // Convolve dy(?, ?, ?, ch) with pos mask(:, :, :, d) to get
        // dx(xD, xR, xC, ch).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;

        for (int wD = 0; wD < ${c};
           wD += ${s}) {
          float dyD = float(dyDCorner + wD) / ${e}.0;

          if (dyD < 0.0 || dyD >= ${t.outDepth}.0 || fract(dyD) > 0.0) {
            continue;
          }
          int idyD = int(dyD);

          for (int wR = 0; wR < ${l};
              wR += ${a}) {
            float dyR = float(dyRCorner + wR) / ${o}.0;

            if (dyR < 0.0 || dyR >= ${t.outHeight}.0 ||
                fract(dyR) > 0.0) {
              continue;
            }
            int idyR = int(dyR);

            for (int wC = 0; wC < ${u};
                wC += ${i}) {
              float dyC = float(dyCCorner + wC) / ${n}.0;

              if (dyC < 0.0 || dyC >= ${t.outWidth}.0 ||
                  fract(dyC) > 0.0) {
                continue;
              }
              int idyC = int(dyC);

              float dyValue = getDy(batch, idyD, idyR, idyC, ch);
              int maxPosValue = ${d} -
                  int(getMaxPos(batch, idyD, idyR, idyC, ch));

              // Get the current value, check it against the value from the
              // position matrix.
              int curPosValue =
                  wD * ${l} * ${u} +
                  wR * ${u} + wC;
              float mask = float(maxPosValue == curPosValue ? 1.0 : 0.0);

              dotProd += dyValue * mask;
            }
          }
        }
        setOutput(dotProd);
      }
    `}};function Gz(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,input:s}=t,a=s,{filterSize:i,strides:c,pad:l,dimRoundingMode:u}=o,p=[1,1,1],m=I.computePool3DInfo(a.shape,i,c,p,l,u),f=new Vo(m,"max",!0),d=e.runWebGLProgram(f,[a],a.dtype),g=new Em(m),h=e.runWebGLProgram(g,[n,d],a.dtype);return e.disposeIntermediateTensorInfo(d),h}var X1={kernelName:dl,backendName:"webgl",kernelFunc:Gz};function Uz(r){let{inputs:t,backend:e,attrs:o}=r,{dy:n,input:s,output:a}=t,i=s;Gr([s,a],"maxPoolGrad");let{filterSize:c,strides:l,pad:u,dimRoundingMode:p}=o,m=I.computePool2DInfo(i.shape,c,l,1,u,p),f=!0,d=new Nr(m,"max",f),g=e.runWebGLProgram(d,[i],i.dtype),h=new km(m),x=e.runWebGLProgram(h,[n,g],i.dtype);return e.disposeIntermediateTensorInfo(g),x}var Y1={kernelName:fl,backendName:"webgl",kernelFunc:Uz};function Z1(r,t,e,o){let n=new Nr(e,"max",!1),s=o.runWebGLProgram(n,[r],"float32");n=new Nr(e,"max",!0,!0,t);let a=o.runWebGLProgram(n,[r],"float32");return[s,a]}var Q1={kernelName:xa,backendName:"webgl",kernelFunc:({inputs:r,attrs:t,backend:e})=>{let{x:o}=r,{filterSize:n,strides:s,pad:a,includeBatchInIndex:i}=t,c=e;y.assert(o.shape.length===4,()=>`Error in maxPool: input must be rank 4 but got rank ${o.shape.length}.`);let l=[1,1];y.assert(I.eitherStridesOrDilationsAreOne(s,l),()=>`Error in maxPool: Either strides or dilations must be 1. Got strides ${s} and dilations '${l}'`);let u=I.computePool2DInfo(o.shape,n,s,l,a),[p,m]=Z1(o,i,u,c);return[p,m]}};function J1(r,t,e,o){let n=y.sizeFromShape(t),a=y.sizeFromShape(r.shape)/n,i=K({inputs:{x:r},attrs:{shape:[a,n]},backend:o}),c=Xe(i,"float32","mean",o),l=K({inputs:{x:c},attrs:{shape:e},backend:o});return o.disposeIntermediateTensorInfo(i),o.disposeIntermediateTensorInfo(c),l}var tk={kernelName:ya,backendName:"webgl",kernelFunc:({inputs:r,attrs:t,backend:e})=>{let{x:o}=r,{keepDims:n,axis:s}=t,a=e,i=o.shape.length,c=y.parseAxisParam(s,o.shape),l=c,u=I.getAxesPermutation(l,i),p=u!=null,m=a.shouldExecuteOnCPU([o]),f=[],d=o;if(p){if(m){let w=a.texData.get(d.dataId).values,E=new Array(i);for(let A=0;A<E.length;A++)E[A]=o.shape[u[A]];let $=bs(w,o.shape,o.dtype,u,E);d=a.makeTensorInfo(E,o.dtype);let R=a.texData.get(d.dataId);R.values=$}else d=Bo(o,u,a);f.push(d),l=I.getInnerMostAxes(l.length,i)}I.assertAxesAreInnerMostDims("sum",l,i);let[g,h]=I.computeOutAndReduceShapes(d.shape,l),x=g;n&&(x=I.expandShapeToKeepDim(g,c));let b=J1(d,h,x,a);for(let N of f)a.disposeIntermediateTensorInfo(N);return b}};function Hz(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o,i=n.shape.length,c=y.parseAxisParam(s,n.shape),l=c,u=I.getAxesPermutation(l,i),p=n;u!=null&&(p=Pt({inputs:{x:n},backend:e,attrs:{perm:u}}),l=I.getInnerMostAxes(l.length,n.shape.length)),I.assertAxesAreInnerMostDims("min",l,i);let[m,f]=I.computeOutAndReduceShapes(p.shape,l),d=y.sizeFromShape(f),g=K({inputs:{x:p},backend:e,attrs:{shape:[-1,d]}}),h=Xe(g,g.dtype,"min",e),x;if(a){let b=I.expandShapeToKeepDim(m,c);x=K({inputs:{x:h},backend:e,attrs:{shape:b}})}else x=K({inputs:{x:h},backend:e,attrs:{shape:m}});return e.disposeIntermediateTensorInfo(g),e.disposeIntermediateTensorInfo(h),u!=null&&e.disposeIntermediateTensorInfo(p),x}var ek={kernelName:"Min",backendName:"webgl",kernelFunc:Hz};var Kz=Gi+`
  return min(a, b);
`,qz=`
  vec4 result = vec4(min(a, b));
  bvec4 isNaNA = isnan(a);
  bvec4 isNaNB = isnan(b);
  bvec4 isNaN = bvec4(isNaNA.x || isNaNB.x, isNaNA.y || isNaNB.y, isNaNA.z || isNaNB.z, isNaNA.w || isNaNB.w);
  `+je+`
  return result;
`,jz=Rt({opSnippet:Kz,packedOpSnippet:qz,cpuKernelImpl:nI}),rk={kernelName:wn,backendName:"webgl",kernelFunc:jz};var $m=class{constructor(t,e,o){this.variableNames=["x"],this.outputShape=e.map((u,p)=>u[0]+t[p]+u[1]);let n=t.length,s=mt(n),a=e.map(u=>u[0]).join(","),i=e.map((u,p)=>u[0]+t[p]).join(","),c=["coords[0]","coords[1]","coords[2]","coords[3]"].slice(0,n),l=o==="reflect"?0:1;if(n===1){this.userCode=`
        int start = ${a};
        int end = ${i};

        void main() {
          int outC = getOutputCoords();
          if (outC < start) {
            outC = start * 2 - outC - ${l};
          } else if(outC >= end) {
            outC = (end - 1) * 2 - outC + ${l};
          }
          setOutput(getX(outC - start));
        }
      `;return}this.userCode=`
      ${s} start = ${s}(${a});
      ${s} end = ${s}(${i});

      void main() {
        ${s} outC = getOutputCoords();
        for (int i = 0; i < ${n}; i++) {
          if (outC[i] < start[i]) {
            outC[i] = start[i] * 2 - outC[i] - ${l};
          } else if(outC[i] >= end[i]) {
            outC[i] = (end[i] - 1) * 2 - outC[i] + ${l};
          }
        }
        ${s} coords = outC - start;
        setOutput(getX(${c}));
      }
    `}};var Rm=class{constructor(t,e,o){this.variableNames=["x"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=e.map((d,g)=>d[0]+t[g]+d[1]);let n=t.length,s=mt(n),a=e.map(d=>d[0]).join(","),i=e.map((d,g)=>d[0]+t[g]).join(","),c=Xt("rc",n),l=Xt("source",n),u=`${c[n-1]} < ${this.outputShape[n-1]}`,p=n===1?"source":`vec2(${l.slice(-2).join()})`,m=o==="reflect"?0:1,f="";if(n===1){let d=`
        ${s} source = rc;
        if (source < start) {
          source = start * 2 - source - ${m};
        } else if (source >= end) {
          source = (end - 1) * 2 - source + ${m};
        }
        source -= start;
      `;f=`
        ${s} rc = outputLoc;
        ${d}
        result[0] = getChannel(getX(${l.join()}), ${p});
        ${c[n-1]} += 1;
        if(${u}) {
          ${d}
          result[1] = getChannel(getX(${l.join()}), ${p});
        }
      `}else{let d=`
        ${s} source = rc;
        ${s} lt = ${s}(lessThan(source, start));
        ${s} gte = ${s}(greaterThanEqual(source, end));
        ${s} orig = 1 - (lt + gte);
        source = orig * source +
                lt * (start * 2 - source - ${m}) +
                gte * ((end - 1) * 2 - source + ${m});
        source -= start;
      `;f=`
        ${s} rc = outputLoc;
        ${d}
        result[0] = getChannel(getX(${l.join()}), ${p});
        ${c[n-1]} += 1;
        if(${u}) {
          ${d}
          result[1] = getChannel(getX(${l.join()}), ${p});
        }
        rc = outputLoc;
        ${c[n-2]} += 1;
        if(${c[n-2]} < ${this.outputShape[n-2]}) {
          ${d}
          result[2] = getChannel(getX(${l.join()}), ${p});
          ${c[n-1]} += 1;
          if(${u}) {
            ${d}
            result[3] = getChannel(getX(${l.join()}), ${p});
          }
        }
      `}this.userCode=`
      const ${s} start = ${s}(${a});
      const ${s} end = ${s}(${i});

      void main() {
        ${s} outputLoc = getOutputCoords();
        vec4 result = vec4(0.);
        ${f}
        setOutput(result);
      }
    `}};var Xz=({inputs:r,backend:t,attrs:e})=>{let{x:o}=r,{paddings:n,mode:s}=e,a=D().getBool("WEBGL_PACK_ARRAY_OPERATIONS")?new Rm(o.shape,n,s):new $m(o.shape,n,s);return t.runWebGLProgram(a,[o],o.dtype)},ok={kernelName:ba,backendName:"webgl",kernelFunc:Xz};var Yz=`if (b == 0.0) return NAN;
  return mod(a, b);`,Zz=`
  vec4 result = mod(a, b);
  bvec4 isNaN = equal(b, vec4(0.0));
  `+je+`
  return result;
`,Qz=Rt({opSnippet:Yz,packedOpSnippet:Zz}),nk={kernelName:"Mod",backendName:"webgl",kernelFunc:Qz};var Am=class{constructor(t,e,o){this.variableNames=["probs"],this.customUniforms=[{name:"seed",type:"float"}],this.outputShape=[t,o],this.userCode=`
      void main() {
        ivec2 coords = getOutputCoords();
        int batch = coords[0];

        float r = random(seed);
        float cdf = 0.0;

        for (int i = 0; i < ${e-1}; i++) {
          cdf += getProbs(batch, i);

          if (r < cdf) {
            setOutput(float(i));
            return;
          }
        }

        // If no other event happened, last event happened.
        setOutput(float(${e-1}));
      }
    `}};var Jz=`
if (a == b) {
  return 1.0;
};
return a / b;`,tW=`
  // vec4 one = vec4(equal(a, b));
  // return one + (vec4(1.0) - one) * a / b;
  vec4 result = a / b;
  if(a.x == b.x) {
    result.x = 1.;
  }
  if(a.y == b.y) {
    result.y = 1.;
  }
  if(a.z == b.z) {
    result.z = 1.;
  }
  if(a.w == b.w) {
    result.w = 1.;
  }

  return result;
`,tg=Rt({opSnippet:Jz,packedOpSnippet:tW,checkOutOfBounds:!0}),sk={kernelName:nn,backendName:"webgl",kernelFunc:tg};var ak="return a - b;",eg=Rt({opSnippet:ak,packedOpSnippet:ak,supportsComplex:!0,cpuKernelImpl:II}),ik={kernelName:"Sub",backendName:"webgl",kernelFunc:eg};function rg(r){let{inputs:t,backend:e,attrs:o}=r,{logits:n}=t,{dim:s}=o,a=y.parseAxisParam([s],n.shape),i=Jh({inputs:{x:n},backend:e,attrs:{reductionIndices:a,keepDims:!1}}),c=I.expandShapeToKeepDim(i.shape,a),l=K({inputs:{x:i},backend:e,attrs:{shape:c}}),u=eg({inputs:{a:n,b:l},backend:e}),p=Yh({inputs:{x:u},backend:e}),m=Cs({inputs:{x:p},backend:e,attrs:{axis:a,keepDims:!1}}),f=K({inputs:{x:m},backend:e,attrs:{shape:c}}),d=tg({inputs:{a:p,b:f},backend:e});return e.disposeIntermediateTensorInfo(i),e.disposeIntermediateTensorInfo(l),e.disposeIntermediateTensorInfo(u),e.disposeIntermediateTensorInfo(p),e.disposeIntermediateTensorInfo(m),e.disposeIntermediateTensorInfo(f),d}var ck={kernelName:Ka,backendName:"webgl",kernelFunc:rg};function eW(r){let{inputs:t,backend:e,attrs:o}=r,{logits:n}=t,{numSamples:s,seed:a,normalized:i}=o,c=i?n:rg({inputs:{logits:n},backend:e,attrs:{dim:n.shape.length-1}}),l=c.shape[0],u=c.shape[1],p=new Am(l,u,s),m=[[a]],f=e.runWebGLProgram(p,[c],"int32",m);return i||e.disposeIntermediateTensorInfo(c),f}var lk={kernelName:Ca,backendName:"webgl",kernelFunc:eW};var rW=oe+`
  return -x;
`,oW=`
  vec4 result = -x;
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`;function nW(r){let{inputs:t,backend:e}=r,{x:o}=t;if(e.shouldExecuteOnCPU([o])){let s=e.texData.get(o.dataId),[a,i]=aI(s.values,o.shape,o.dtype);return e.makeTensorInfo(i,o.dtype,a)}let n;return D().getBool("WEBGL_PACK_UNARY_OPERATIONS")?n=new Le(o.shape,oW):n=new de(o.shape,rW),e.runWebGLProgram(n,[o],o.dtype)}var uk={kernelName:"Neg",backendName:"webgl",kernelFunc:nW};var sW=be.nonMaxSuppressionV3Impl;function aW(r){I.warn("tf.nonMaxSuppression() in webgl locks the UI thread. Call tf.nonMaxSuppressionAsync() instead");let{inputs:t,backend:e,attrs:o}=r,{boxes:n,scores:s}=t,{maxOutputSize:a,iouThreshold:i,scoreThreshold:c}=o,l=e.readSync(n.dataId),u=e.readSync(s.dataId),{selectedIndices:p}=sW(l,u,a,i,c);return e.makeTensorInfo([p.length],"int32",new Int32Array(p))}var pk={kernelName:Sa,backendName:"webgl",kernelFunc:aW};var iW=be.nonMaxSuppressionV4Impl;function cW(r){I.warn("tf.nonMaxSuppression() in webgl locks the UI thread. Call tf.nonMaxSuppressionAsync() instead");let{inputs:t,backend:e,attrs:o}=r,{boxes:n,scores:s}=t,{maxOutputSize:a,iouThreshold:i,scoreThreshold:c,padToMaxOutputSize:l}=o,u=e.readSync(n.dataId),p=e.readSync(s.dataId),{selectedIndices:m,validOutputs:f}=iW(u,p,a,i,c,l);return[e.makeTensorInfo([m.length],"int32",new Int32Array(m)),e.makeTensorInfo([],"int32",new Int32Array([f]))]}var mk={kernelName:wa,backendName:"webgl",kernelFunc:cW};var lW=be.nonMaxSuppressionV5Impl;function uW(r){I.warn("tf.nonMaxSuppression() in webgl locks the UI thread. Call tf.nonMaxSuppressionAsync() instead");let{inputs:t,backend:e,attrs:o}=r,{boxes:n,scores:s}=t,{maxOutputSize:a,iouThreshold:i,scoreThreshold:c,softNmsSigma:l}=o,u=e.readSync(n.dataId),p=e.readSync(s.dataId),m=a,f=i,d=c,g=l,{selectedIndices:h,selectedScores:x}=lW(u,p,m,f,d,g);return[e.makeTensorInfo([h.length],"int32",new Int32Array(h)),e.makeTensorInfo([x.length],"float32",new Float32Array(x))]}var fk={kernelName:Na,backendName:"webgl",kernelFunc:uW};var Dm=class{constructor(t,e,o,n){this.variableNames=["indices"],this.outputShape=[t,e],this.userCode=`
      void main() {
        ivec2 coords = getOutputCoords();
        int index = round(getIndices(coords.x));
        setOutput(mix(float(${n}), float(${o}),
                      float(index == coords.y)));
      }
    `}};var pW=r=>{let{inputs:t,backend:e,attrs:o}=r,{indices:n}=t,{dtype:s,depth:a,onValue:i,offValue:c}=o,l=y.sizeFromShape(n.shape),u=new Dm(l,a,i,c),p=K({inputs:{x:n},backend:e,attrs:{shape:[l]}}),m=e.runWebGLProgram(u,[p],s);e.disposeIntermediateTensorInfo(p);let f=[...n.shape,a],d=K({inputs:{x:m},backend:e,attrs:{shape:f}});return e.disposeIntermediateTensorInfo(m),d},dk={kernelName:Ia,backendName:"webgl",kernelFunc:pW};function tl(r){let{inputs:t,backend:e}=r,{x:o}=t;if(o.dtype==="complex64"){let n=io({inputs:{input:o},backend:e}),s=tl({inputs:{x:n},backend:e}),a=ws({inputs:{input:o},backend:e}),i=tl({inputs:{x:a},backend:e}),c=Ve({inputs:{real:s,imag:i},backend:e});return e.disposeIntermediateTensorInfo(n),e.disposeIntermediateTensorInfo(s),e.disposeIntermediateTensorInfo(a),e.disposeIntermediateTensorInfo(i),c}else return co({attrs:{shape:o.shape,dtype:o.dtype,value:o.dtype==="string"?"":0},backend:e})}var hk={kernelName:ii,backendName:"webgl",kernelFunc:tl};function gk(r){let{inputs:t,backend:e}=r,{x:o}=t;if(o.dtype==="string")throw new Error("onesLike is not supported under string dtype");if(o.dtype==="complex64"){let n=io({inputs:{input:o},backend:e}),s=gk({inputs:{x:n},backend:e}),a=ws({inputs:{input:o},backend:e}),i=tl({inputs:{x:a},backend:e}),c=Ve({inputs:{real:s,imag:i},backend:e});return e.disposeIntermediateTensorInfo(n),e.disposeIntermediateTensorInfo(s),e.disposeIntermediateTensorInfo(a),e.disposeIntermediateTensorInfo(i),c}else return co({attrs:{shape:o.shape,dtype:o.dtype,value:1},backend:e})}var xk={kernelName:Ta,backendName:"webgl",kernelFunc:gk};function mW(r){let{inputs:t,backend:e,attrs:o}=r,{axis:n}=o;if(t.length===1)return gm({inputs:{input:t[0]},backend:e,attrs:{dim:n}});let s=t[0].shape,a=t[0].dtype;t.forEach(u=>{y.assertShapesMatch(s,u.shape,"All tensors passed to stack must have matching shapes"),y.assert(a===u.dtype,()=>"All tensors passed to stack must have matching dtypes")});let i=[],c=t.map(u=>{let p=gm({inputs:{input:u},backend:e,attrs:{dim:n}});return i.push(p),p}),l=Xh({inputs:c,backend:e,attrs:{axis:n}});return i.forEach(u=>e.disposeIntermediateTensorInfo(u)),l}var yk={kernelName:va,backendName:"webgl",kernelFunc:mW};var _m=class{constructor(t,e,o){this.variableNames=["x"],this.customUniforms=[{name:"value",type:"float"}],this.outputShape=e.map((l,u)=>l[0]+t[u]+l[1]);let n=t.length,s=mt(n),a=e.map(l=>l[0]).join(","),i=e.map((l,u)=>l[0]+t[u]).join(","),c=["coords[0]","coords[1]","coords[2]","coords[3]"].slice(0,n);if(n===1){this.userCode=`
        int start = ${a};
        int end = ${i};

        void main() {
          int outC = getOutputCoords();
          if (outC < start || outC >= end) {
            setOutput(value);
          } else {
            setOutput(getX(outC - start));
          }
        }
      `;return}this.userCode=`
      ${s} start = ${s}(${a});
      ${s} end = ${s}(${i});

      void main() {
        ${s} outC = getOutputCoords();
        if (any(lessThan(outC, start)) || any(greaterThanEqual(outC, end))) {
          setOutput(value);
        } else {
          ${s} coords = outC - start;
          setOutput(getX(${c}));
        }
      }
    `}};var Fm=class{constructor(t,e,o){this.variableNames=["x"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"value",type:"float"}],this.outputShape=e.map((g,h)=>g[0]+t[h]+g[1]);let n=t.length,s=mt(n),a=e.map(g=>g[0]).join(","),i=e.map((g,h)=>g[0]+t[h]).join(","),c=Xt("rc",n),l=Xt("source",n),u=`${c[n-1]} < ${this.outputShape[n-1]}`,p=n===1?"source":`vec2(${l.slice(-2).join()})`,m=[`${s} rc = outputLoc;`,`${c[n-1]} += 1;
       if(${u}) {
      `,n===1?"":`}
       rc = outputLoc;
       ${c[n-2]} += 1;
       if(${c[n-2]} < ${this.outputShape[n-2]}) {`,n===1?"":`  ${c[n-1]} += 1;
         if(${u}) {`],f=n===1?"rc < start || rc >= end":"any(lessThan(rc, start)) || any(greaterThanEqual(rc, end))",d="";for(let g=0,h=n===1?2:4;g<h;g++)d+=`
        ${m[g]}
        if (${f}) {
          result[${g}] = float(value);
        } else {
          ${s} source = rc - start;
          result[${g}] = getChannel(getX(${l.join()}), ${p});
        }
      `;d+=n===1?"} ":"}}",this.userCode=`
      const ${s} start = ${s}(${a});
      const ${s} end = ${s}(${i});

      void main() {
        ${s} outputLoc = getOutputCoords();
        vec4 result = vec4(0.);
        ${d}
        setOutput(result);
      }
    `}};var og=r=>{let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{paddings:s,constantValue:a}=o;if(y.sizeFromShape(n.shape)===0){let l=s.map((u,p)=>u[0]+n.shape[p]+u[1]);return co({backend:e,attrs:{shape:l,value:a,dtype:n.dtype}})}let i=D().getBool("WEBGL_PACK_ARRAY_OPERATIONS")?new Fm(n.shape,s,a):new _m(n.shape,s,a),c=[[a]];return e.runWebGLProgram(i,[n],n.dtype,c)},bk={kernelName:ka,backendName:"webgl",kernelFunc:og};var fW=`
  if(a < 0.0 && floor(b) < b){
    return NAN;
  }
  if (b == 0.0) {
    return 1.0;
  }
  return (round(mod(b, 2.0)) != 1) ?
      pow(abs(a), b) : sign(a) * pow(abs(a), b);
`,dW=`
  // isModRound1 has 1 for components with round(mod(b, 2.0)) == 1, 0 otherwise.
  vec4 isModRound1 = vec4(equal(round(mod(b, 2.0)), ivec4(1)));
  vec4 multiplier = sign(a) * isModRound1 + (vec4(1.0) - isModRound1);
  vec4 result = multiplier * pow(abs(a), b);

  // Ensure that a^0 = 1, including 0^0 = 1 as this correspond to TF and JS
  bvec4 isExpZero = equal(b, vec4(0.0));
  result.r = isExpZero.r ? 1.0 : result.r;
  result.g = isExpZero.g ? 1.0 : result.g;
  result.b = isExpZero.b ? 1.0 : result.b;
  result.a = isExpZero.a ? 1.0 : result.a;

  bvec4 isNaN1 = lessThan(a, vec4(0.0));
  bvec4 isNaN2 = lessThan(floor(b), b);
  bvec4 isNaN = bvec4(isNaN1.x && isNaN2.x, isNaN1.y && isNaN2.y, isNaN1.z && isNaN2.z, isNaN1.w && isNaN2.w);
  `+je+`
  return result;
`,hW=Rt({opSnippet:fW,packedOpSnippet:dW}),Ck={kernelName:"Pow",backendName:"webgl",kernelFunc:hW};function gW(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{axis:s,keepDims:a}=o,i=n.shape.length,c=[],l=y.parseAxisParam(s,n.shape),u=l,p=I.getAxesPermutation(u,i),m=n;p!=null&&(m=Pt({inputs:{x:n},backend:e,attrs:{perm:p}}),u=I.getInnerMostAxes(u.length,i),c.push(m)),I.assertAxesAreInnerMostDims("prod",u,i);let f;if(e.shouldExecuteOnCPU([m])){let d=e.texData.get(m.dataId).values,{outVals:g,outShape:h,outDtype:x}=cI(m.shape,m.dtype,d,u);f=e.makeTensorInfo(h,x,g)}else{let[d,g]=I.computeOutAndReduceShapes(m.shape,u),h=y.sizeFromShape(g),x=K({inputs:{x:m},backend:e,attrs:{shape:[-1,h]}}),b=jn(n.dtype),N=Xe(x,b,"prod",e);f=K({inputs:{x:N},backend:e,attrs:{shape:d}}),c.push(x),c.push(N)}if(a){c.push(f);let d=I.expandShapeToKeepDim(f.shape,l);f=K({inputs:{x:f},backend:e,attrs:{shape:d}})}return c.forEach(d=>e.disposeIntermediateTensorInfo(d)),f}var Sk={kernelName:$a,backendName:"webgl",kernelFunc:gW};function xW(r){let{inputs:t,backend:e,attrs:o}=r,{paramsNestedSplits:n,paramsDenseValues:s,indices:a}=t,{outputRaggedRank:i}=o,c=n.map(x=>e.readSync(x.dataId)),l=n.map(x=>x.shape),u=e.readSync(s.dataId),p=e.readSync(a.dataId),[m,f,d]=lI(c,l,u,s.shape,s.dtype,p,a.shape,i),g=m.map(x=>e.makeTensorInfo([x.length],"int32",x)),h=e.makeTensorInfo(d,s.dtype,f);return g.concat([h])}var wk={kernelName:Ra,backendName:"webgl",kernelFunc:xW};function yW(r){let{inputs:t,backend:e}=r,{starts:o,limits:n,deltas:s}=t,a=e.readSync(o.dataId),i=e.readSync(n.dataId),c=e.readSync(s.dataId),[l,u]=uI(a,o.shape,o.dtype,i,n.shape,c,s.shape),p=e.makeTensorInfo([l.length],"int32",l),m=e.makeTensorInfo([u.length],o.dtype,u);return[p,m]}var Nk={kernelName:Aa,backendName:"webgl",kernelFunc:yW};function bW(r){let{inputs:t,backend:e,attrs:o}=r,{shape:n,values:s,defaultValue:a,rowPartitionTensors:i}=t,{rowPartitionTypes:c}=o,l=e.readSync(n.dataId),u=e.readSync(s.dataId),p=e.readSync(a.dataId),m=i.map(h=>e.readSync(h.dataId)),f=i.map(h=>h.shape),[d,g]=pI(l,n.shape,u,s.shape,s.dtype,p,a.shape,m,f,c);return e.makeTensorInfo(d,s.dtype,g)}var Tk={kernelName:Da,backendName:"webgl",kernelFunc:bW};var ng=r=>{let{backend:t,attrs:e}=r,{start:o,stop:n,step:s,dtype:a}=e,i=mI(o,n,s,a);return t.makeTensorInfo([i.length],a,i)},Ik={kernelName:_a,backendName:"webgl",kernelFunc:ng};var CW="return 1.0 / x;",SW=nt({opSnippet:CW}),vk={kernelName:In,backendName:"webgl",kernelFunc:SW};var wW=oe+`
  return (x < 0.0) ? 0.0 : x;
`,NW=`
  vec4 result = x * vec4(greaterThanEqual(x, vec4(0.0)));
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,TW=nt({opSnippet:wW,packedOpSnippet:NW}),kk={kernelName:vn,backendName:"webgl",kernelFunc:TW};var IW=oe+`
  return (x < 0.0) ? 0.0 : min(6.0, x);
`,vW=`
  vec4 result = min(x, vec4(6.)) * vec4(greaterThanEqual(x, vec4(0.0)));
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,kW=nt({opSnippet:IW,packedOpSnippet:vW}),Ek={kernelName:kn,backendName:"webgl",kernelFunc:kW};var Om=class{constructor(t,e,o,n,s){this.variableNames=["A"],this.outputShape=[];let[a,i,c,l]=t;this.outputShape=[a,e,o,l];let u=[n&&e>1?i-1:i,n&&o>1?c-1:c],p=[n&&e>1?e-1:e,n&&o>1?o-1:o],m;s?m="(vec2(yRC) + vec2(0.5)) * effectiveInputOverOutputRatioRC - vec2(0.5)":m="vec2(yRC) * effectiveInputOverOutputRatioRC",this.userCode=`
      const vec2 effectiveInputOverOutputRatioRC = vec2(
          ${u[0]/p[0]},
          ${u[1]/p[1]});
      const vec2 inputShapeRC = vec2(${i}.0, ${c}.0);

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        ivec2 yRC = coords.yz;

        // Fractional source index.
        vec2 sourceFracIndexRC = ${m};

        // Compute the four integer indices.
        ivec2 sourceFloorRC = ivec2(max(sourceFracIndexRC, vec2(0.0)));
        ivec2 sourceCeilRC = ivec2(
          min(inputShapeRC - 1.0, ceil(sourceFracIndexRC)));

        float topLeft = getA(b, sourceFloorRC.x, sourceFloorRC.y, d);
        float bottomLeft = getA(b, sourceCeilRC.x, sourceFloorRC.y, d);
        float topRight = getA(b, sourceFloorRC.x, sourceCeilRC.y, d);
        float bottomRight = getA(b, sourceCeilRC.x, sourceCeilRC.y, d);

        vec2 fracRC = sourceFracIndexRC - vec2(sourceFloorRC);

        float top = topLeft + (topRight - topLeft) * fracRC.y;
        float bottom = bottomLeft + (bottomRight - bottomLeft) * fracRC.y;
        float newValue = top + (bottom - top) * fracRC.x;

        setOutput(newValue);
      }
    `}};var Pm=class{constructor(t,e,o,n,s){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=[];let[a,i,c,l]=t;this.outputShape=[a,e,o,l];let u=[n&&e>1?i-1:i,n&&o>1?c-1:c],p=[n&&e>1?e-1:e,n&&o>1?o-1:o],m;s?m="(vec3(yRC) + vec3(0.5)) * effectiveInputOverOutputRatioRC - vec3(0.5)":m="vec3(yRC) * effectiveInputOverOutputRatioRC",this.userCode=`
      const vec3 effectiveInputOverOutputRatioRC = vec3(
          ${u[0]/p[0]},
          ${u[1]/p[1]},
          ${u[1]/p[1]});
      const vec3 inputShapeRC = vec3(${i}.0, ${c}.0,
                                     ${c}.0);

      float getAValue(int b, int r, int c, int d) {
        return getChannel(getA(b, r, c, d), vec2(c, d));
      }

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        // Calculate values for next column in yRC.z.
        ivec3 yRC = coords.yzz + ivec3(0, 0, 1);

        // Fractional source index.
        vec3 sourceFracIndexRC = ${m};

        // Compute the four integer indices.
        ivec3 sourceFloorRC = ivec3(max(sourceFracIndexRC, vec3(0.0)));
        ivec3 sourceCeilRC = ivec3(
          min(inputShapeRC - 1.0, ceil(sourceFracIndexRC)));

        // Should we calculate next column and row elements in 2x2 packed cell.
        bool hasNextCol = d < ${l-1};
        bool hasNextRow = coords.z < ${o-1};

        // In parallel, construct four corners for all four components in
        // packed 2x2 cell.
        vec4 topLeft = vec4(
          getAValue(b, sourceFloorRC.x, sourceFloorRC.y, d),
          hasNextCol ? getAValue(b, sourceFloorRC.x, sourceFloorRC.y, d + 1)
                     : 0.0,
          hasNextRow ? getAValue(b, sourceFloorRC.x, sourceFloorRC.z, d)
                     : 0.0,
          (hasNextRow && hasNextCol) ?
            getAValue(b, sourceFloorRC.x, sourceFloorRC.z, d + 1) : 0.0);

        vec4 bottomLeft = vec4(
          getAValue(b, sourceCeilRC.x, sourceFloorRC.y, d),
          hasNextCol ? getAValue(b, sourceCeilRC.x, sourceFloorRC.y, d + 1)
                     : 0.0,
          hasNextRow ? getAValue(b, sourceCeilRC.x, sourceFloorRC.z, d)
                     : 0.0,
          (hasNextRow && hasNextCol) ?
            getAValue(b, sourceCeilRC.x, sourceFloorRC.z, d + 1) : 0.0);

        vec4 topRight = vec4(
          getAValue(b, sourceFloorRC.x, sourceCeilRC.y, d),
          hasNextCol ? getAValue(b, sourceFloorRC.x, sourceCeilRC.y, d + 1)
                     : 0.0,
          hasNextRow ? getAValue(b, sourceFloorRC.x, sourceCeilRC.z, d)
                     : 0.0,
          (hasNextRow && hasNextCol) ?
            getAValue(b, sourceFloorRC.x, sourceCeilRC.z, d + 1) : 0.0);

        vec4 bottomRight = vec4(
          getAValue(b, sourceCeilRC.x, sourceCeilRC.y, d),
          hasNextCol ? getAValue(b, sourceCeilRC.x, sourceCeilRC.y, d + 1)
                     : 0.0,
          hasNextRow ? getAValue(b, sourceCeilRC.x, sourceCeilRC.z, d)
                     : 0.0,
          (hasNextRow && hasNextCol) ?
            getAValue(b, sourceCeilRC.x, sourceCeilRC.z, d + 1) : 0.0);

        vec3 fracRC = sourceFracIndexRC - vec3(sourceFloorRC);

        vec4 top = mix(topLeft, topRight, fracRC.yyzz);
        vec4 bottom = mix(bottomLeft, bottomRight, fracRC.yyzz);
        vec4 newValue = mix(top, bottom, fracRC.x);

        setOutput(newValue);
      }
    `}};function EW(r){let{inputs:t,backend:e,attrs:o}=r,{images:n}=t,{alignCorners:s,halfPixelCenters:a,size:i}=o,[c,l]=i,u=D().getBool("WEBGL_PACK_IMAGE_OPERATIONS")?new Pm(n.shape,c,l,s,a):new Om(n.shape,c,l,s,a);return e.runWebGLProgram(u,[n],"float32")}var $k={kernelName:La,backendName:"webgl",kernelFunc:EW};var Lm=class{constructor(t,e,o){this.variableNames=["dy"],this.outputShape=[],this.outputShape=e;let[,n,s]=e,[,a,i]=t,c=[o&&a>1?n-1:n,o&&i>1?s-1:s],l=[o&&a>1?a-1:a,o&&i>1?i-1:i],u=c[0]/l[0],p=c[1]/l[1],m=1/u,f=1/p,d=Math.ceil(m)*2+2,g=Math.ceil(f)*2+2;this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        int r = coords[1];
        int c = coords[2];

        float accumulator = 0.0;

        const float heightScale = float(${u});
        const float widthScale = float(${p});

        const float invHeightScale = float(${m});
        const float invWidthScale = float(${f});

        const int winHeight = int(${d});
        const int winWidth = int(${g});

        // Compute bounds for where in dy we will look
        float startRLerp = floor(float(r) * invHeightScale);
        int startDyR = int(startRLerp - float(winHeight / 2));

        float startCLerp = floor(float(c) * invWidthScale);
        int startDyC = int(startCLerp - float(winWidth / 2));

        // Loop over dy
        for (int dyROffset = 0; dyROffset < winHeight; dyROffset++) {
          int dyR = dyROffset + startDyR;

          // Guard against the window exceeding the bounds of dy
          if (dyR < 0 || dyR >= ${a}) {
            continue;
          }

          for (int dyCOffset = 0; dyCOffset < winWidth; dyCOffset++) {
            int dyC = dyCOffset + startDyC;

            // Guard against the window exceeding the bounds of dy
            if (dyC < 0 || dyC >= ${i}) {
              continue;
            }

            float dxR = float(dyR) * heightScale;
            int topDxRIndex = int(floor(dxR));
            int bottomDxRIndex = int(min(ceil(dxR), ${n-1}.0));
            float dxRLerp = dxR - float(topDxRIndex);
            float inverseDxRLerp = 1.0 - dxRLerp;

            float dxC = float(dyC) * widthScale;
            int leftDxCIndex = int(floor(dxC));
            int rightDxCIndex = int(min(ceil(dxC), ${s-1}.0));
            float dxCLerp = dxC - float(leftDxCIndex);
            float inverseDxCLerp = 1.0 - dxCLerp;

            if (r == topDxRIndex && c == leftDxCIndex) {
              // topLeft
              accumulator +=
                getDy(b, dyR, dyC, d) * inverseDxRLerp * inverseDxCLerp;
            }

            if (r == topDxRIndex && c == rightDxCIndex) {
              // topRight
              accumulator += getDy(b, dyR, dyC, d) * inverseDxRLerp * dxCLerp;
            }

            if (r == bottomDxRIndex && c == leftDxCIndex) {
              // bottomLeft
              accumulator += getDy(b, dyR, dyC, d) * dxRLerp * inverseDxCLerp;
            }

            if (r == bottomDxRIndex && c == rightDxCIndex) {
              // bottomRight
              accumulator += getDy(b, dyR, dyC, d) * dxRLerp * dxCLerp;
            }
          }
        }
        // End loop over dy

        setOutput(accumulator);
      }
    `}};function $W(r){let{inputs:t,backend:e,attrs:o}=r,{images:n,dy:s}=t,{alignCorners:a}=o,i=new Lm(s.shape,n.shape,a);return e.runWebGLProgram(i,[s],s.dtype)}var Rk={kernelName:gl,backendName:"webgl",kernelFunc:$W};var Bm=class{constructor(t,e,o,n,s){this.variableNames=["A"],this.outputShape=[];let[a,i,c,l]=t;this.outputShape=[a,e,o,l];let u=[n&&e>1?i-1:i,n&&o>1?c-1:c],p=[n&&e>1?e-1:e,n&&o>1?o-1:o],m=n?"0.5":"0.0",f;s?f="max((vec2(yRC) + vec2(0.5)) * effectiveInputOverOutputRatioRC, vec2(0.0))":f="vec2(yRC) * effectiveInputOverOutputRatioRC",this.userCode=`
      const vec2 effectiveInputOverOutputRatioRC = vec2(
          ${u[0]/p[0]},
          ${u[1]/p[1]});
      const vec2 inputShapeRC = vec2(${i}.0, ${c}.0);

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        ivec2 yRC = coords.yz;

        // Fractional source index.
        vec2 sourceFracIndexRC = ${f};

        // Compute the coordinators of nearest neighbor point.
        ivec2 sourceNearestRC = ivec2(
          min(inputShapeRC - 1.0, floor(sourceFracIndexRC + ${m})));
        float newValue = getA(b, sourceNearestRC.x, sourceNearestRC.y, d);

        setOutput(newValue);
      }
    `}};var Vm=class{constructor(t,e,o,n,s){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=[];let[a,i,c,l]=t;this.outputShape=[a,e,o,l];let u=[n&&e>1?i-1:i,n&&o>1?c-1:c],p=[n&&e>1?e-1:e,n&&o>1?o-1:o],m=n?"0.5":"0.0",f;s?f="max((vec3(yRC) + vec3(0.5)) * effectiveInputOverOutputRatioRC, vec3(0.0))":f="vec3(yRC) * effectiveInputOverOutputRatioRC",this.userCode=`
      const vec3 effectiveInputOverOutputRatioRC = vec3(
          ${u[0]/p[0]},
          ${u[1]/p[1]},
          ${u[1]/p[1]});
      const vec3 inputShapeRC = vec3(${i}.0, ${c}.0,
                                     ${c}.0);

      float getAValue(int b, int r, int c, int d) {
        return getChannel(getA(b, r, c, d), vec2(c, d));
      }

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        // Calculate values for next column in yRC.z.
        ivec3 yRC = coords.yzz + ivec3(0, 0, 1);

        // Fractional source index.
        vec3 sourceFracIndexRC = ${f};

        // Compute the coordinators of nearest neighbor point.
        ivec3 sourceNearestRC = ivec3(
          min(inputShapeRC - 1.0, floor(sourceFracIndexRC + ${m})));

        // Should we calculate next column and row elements in 2x2 packed cell.
        bool hasNextCol = d < ${l-1};
        bool hasNextRow = coords.z < ${o-1};

        vec4 newValue = vec4(
          getAValue(b, sourceNearestRC.x, sourceNearestRC.y, d),
          hasNextCol ? getAValue(b, sourceNearestRC.x, sourceNearestRC.y, d + 1)
                     : 0.0,
          hasNextRow ? getAValue(b, sourceNearestRC.x, sourceNearestRC.z, d)
                     : 0.0,
          (hasNextRow && hasNextCol) ?
            getAValue(b, sourceNearestRC.x, sourceNearestRC.z, d + 1) : 0.0);

        setOutput(newValue);
      }
    `}};function RW(r){let{inputs:t,backend:e,attrs:o}=r,{images:n}=t,{alignCorners:s,halfPixelCenters:a,size:i}=o,[c,l]=i,u=D().getBool("WEBGL_PACK_IMAGE_OPERATIONS")?new Vm(n.shape,c,l,s,a):new Bm(n.shape,c,l,s,a);return e.runWebGLProgram(u,[n],n.dtype)}var Ak={kernelName:Pa,backendName:"webgl",kernelFunc:RW};var Mm=class{constructor(t,e,o){this.variableNames=["dy"],this.outputShape=[],this.outputShape=e;let[,n,s]=e,[,a,i]=t,c=[o&&a>1?n-1:n,o&&i>1?s-1:s],l=[o&&a>1?a-1:a,o&&i>1?i-1:i],u=c[0]/l[0],p=c[1]/l[1],m=1/u,f=1/p,d=Math.ceil(m)*2+2,g=Math.ceil(f)*2+2;this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        int r = coords[1];
        int c = coords[2];

        float accumulator = 0.0;

        const float heightScale = float(${u});
        const float widthScale = float(${p});

        const float invHeightScale = float(${m});
        const float invWidthScale = float(${f});

        const int winHeight = int(${d});
        const int winWidth = int(${g});

        // Compute bounds for where in dy we will look
        float startRLerp = floor(float(r) * invHeightScale);
        int startDyR = int(floor(startRLerp - float(winHeight / 2)));

        float startCLerp = floor(float(c) * invWidthScale);
        int startDyC = int(floor(startCLerp - float(winWidth / 2)));

        // Loop over dy
        for (int dyROffset = 0; dyROffset < winHeight; dyROffset++) {
          int dyR = dyROffset + startDyR;

          // Guard against the window exceeding the bounds of dy
          if (dyR < 0 || dyR >= ${a}) {
            continue;
          }

          for (int dyCOffset = 0; dyCOffset < winWidth; dyCOffset++) {
            int dyC = dyCOffset + startDyC;

            // Guard against the window exceeding the bounds of dy
            if (dyC < 0 || dyC >= ${i}) {
              continue;
            }

            float sourceFracRow =
              float(${c[0]}) *
                (float(dyR) / float(${l[0]}));

            float sourceFracCol =
                float(${c[1]}) *
                  (float(dyC) / float(${l[1]}));

            int sourceNearestRow = int(min(
                float(int(${n}) - 1),
                ${o} ? float(round(sourceFracRow)) :
                                  float(floor(sourceFracRow))));

            int sourceNearestCol = int(min(
                float(int(${s}) - 1),
                ${o} ? float(round(sourceFracCol)) :
                                  float(floor(sourceFracCol))));

            if (r == sourceNearestRow && c == sourceNearestCol) {
              accumulator += getDy(b, dyR, dyC, d);
            }
          }
        }
        // End loop over dy

        setOutput(accumulator);
      }
    `}};function AW(r){let{inputs:t,backend:e,attrs:o}=r,{images:n,dy:s}=t,{alignCorners:a}=o,i=new Mm(s.shape,n.shape,a);return e.runWebGLProgram(i,[s],s.dtype)}var Dk={kernelName:hl,backendName:"webgl",kernelFunc:AW};var zm=class{constructor(t,e){this.variableNames=["x"];let o=t.length;if(o>4)throw new Error(`WebGL backend: Reverse of rank-${o} tensor is not yet supported`);if(this.outputShape=t,o===1){this.userCode=`
        void main() {
          int coord = getOutputCoords();
          setOutput(getX(${t[0]} - coord - 1));
        }
      `;return}let n=i=>e.indexOf(i)!==-1&&t[i]!==1?`${t[i]} - coords[${i}] - 1`:`coords[${i}]`,s=t.map((i,c)=>n(c)).join(","),a=mt(o);this.userCode=`
      void main() {
        ${a} coords = getOutputCoords();
        setOutput(getX(${s}));
      }
    `}};var Wm=class{constructor(t,e){this.variableNames=["x"],this.packedInputs=!0,this.packedOutput=!0;let o=t.length;if(o>4)throw new Error(`WebGL backend: Reverse of rank-${o} tensor is not yet supported`);this.outputShape=t;let n=Xt("rc",o),s=`${n[o-1]} + 1 < ${this.outputShape[o-1]}`,a=`${n[o-2]} + 1 < ${this.outputShape[o-2]}`,i=mt(o);o===1?this.userCode=`
        void main(){
          int rc = getOutputCoords();
          vec4 result = vec4(0.);
          result.r = getChannel(getX(${t[0]} - rc - 1),
            ${t[0]} - rc - 1);
          if(${s}){
              result.g = getChannel(getX(${t[0]} - (rc  + 1) - 1),
                ${t[0]} - (rc  + 1) - 1);
          }
          setOutput(result);
        }
      `:this.userCode=`
        void main() {
          ${i} rc = getOutputCoords();
          vec4 result = vec4(0.);
          result.r = ${c(n.slice())};
          if(${s}){
            result.g = ${l(n.slice())};
          }
          if(${a}) {
            result.b = ${u(n.slice())};
            if(${s}) {
              result.a = ${p(n.slice())};
            }
          }
          setOutput(result);
        }
    `;function c(d){return m(d)}function l(d){return d[o-1]="("+d[o-1]+" + 1)",m(d)}function u(d){return d[o-2]="("+d[o-2]+" + 1)",m(d)}function p(d){return d[o-1]="("+d[o-1]+" + 1)",d[o-2]="("+d[o-2]+" + 1)",m(d)}function m(d){let g=t.map((b,N)=>f(N,d)),h=g.join(","),x=g.slice(-2).join(",");return`getChannel(getX(${h}), vec2(${x}))`}function f(d,g){return e.indexOf(d)!==-1&&t[d]!==1?`${t[d]} - ${g[d]} - 1`:`${g[d]}`}}};function DW(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{dims:s}=o,a=n.shape.length,i=y.parseAxisParam(s,n.shape);if(a===0)return Yt({inputs:{x:n},backend:e});let c=D().getBool("WEBGL_PACK_ARRAY_OPERATIONS")?new Wm(n.shape,i):new zm(n.shape,i);return e.runWebGLProgram(c,[n],n.dtype)}var _k={kernelName:Ba,backendName:"webgl",kernelFunc:DW};var Gm=class{constructor(t,e){this.variableNames=["Image"],this.outputShape=[],this.customUniforms=[{name:"params",type:"vec4"}];let o=t[1],n=t[2];this.outputShape=t;let s="";typeof e=="number"?s=`float outputValue = ${e.toFixed(2)};`:s=`
        vec3 fill = vec3(${e.join(",")});
        float outputValue = fill[coords[3]];`,this.userCode=`
        void main() {
          ivec4 coords = getOutputCoords();
          int x = coords[2];
          int y = coords[1];
          float coordXFloat = (float(x) - params[0]) * params[3] -
            (float(y) - params[1]) * params[2];
          float coordYFloat = (float(x) - params[0]) * params[2] +
            (float(y) - params[1]) * params[3];
          int coordX = int(round(coordXFloat + params[0]));
          int coordY = int(round(coordYFloat + params[1]));
          ${s}
          if(coordX >= 0 && coordX < ${n} && coordY >= 0 && coordY < ${o}) {
            outputValue = getImage(coords[0], coordY, coordX, coords[3]);
          }
          setOutput(outputValue);
        }
    `}};var Fk={kernelName:ci,backendName:"webgl",kernelFunc:({inputs:r,attrs:t,backend:e})=>{let{image:o}=r,{radians:n,fillValue:s,center:a}=t,i=e,c=new Gm(o.shape,s),[l,u]=I.getImageCenter(a,o.shape[1],o.shape[2]),p=[[l,u,Math.sin(n),Math.cos(n)]];return i.runWebGLProgram(c,[o],o.dtype,p)}};var _W=`
  // OpenGL ES does not support round function.
  // The algorithm is based on banker's rounding.
  float base = floor(x);
  if ((x - base) < 0.5) {
    return floor(x);
  } else if ((x - base) > 0.5) {
    return ceil(x);
  } else {
    if (mod(base, 2.0) == 0.0) {
      return base;
    } else {
      return base + 1.0;
    }
  }
`,FW=nt({opSnippet:_W}),Ok={kernelName:En,backendName:"webgl",kernelFunc:FW};var OW="return inversesqrt(x);",PW=nt({opSnippet:OW,cpuKernelImpl:fI}),Pk={kernelName:$n,backendName:"webgl",kernelFunc:PW};var Mo=class{constructor(t,e,o,n,s,a,i=!0,c=!1){this.variableNames=["updates","indices","defaultValue"],this.outputShape=a;let l=mt(s.length),u=mt(a.length),p="";o===1?p="i":o===2&&(p="i, j");let m=`getIndices(${p})`,f="";n===1?f="i":n===2&&(f="i, coords[1]");let d=`getUpdates(${f})`,g="";c&&(g="coords[0], coords[1]");let h=`getDefaultValue(${g})`,x=e>1?"strides[j]":"strides";this.userCode=`
        ${l} strides = ${l}(${s});

        void main() {
          ${u} coords = getOutputCoords();
          float sum = 0.0;
          bool found = false;
          for (int i = 0; i < ${t}; i++) {
            int flattenedIndex = 0;
            for (int j = 0; j < ${e}; j++) {
              int index = round(${m});
              flattenedIndex += index * ${x};
            }
            if (flattenedIndex == coords[0]) {
              sum += ${d};
              found = true;
            }
          }
          setOutput(mix(${h}, sum, float(found)));
        }
      `}};var Um=class{constructor(t,e,o,n,s,a,i=!0,c=!1){this.variableNames=["updates","indices","defaultValue"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=a;let l=mt(s.length),u=mt(a.length),p="";o===1?p="i":o===2&&(p="i, j");let m=`getIndices(${p})`,f="";n===1?f="i":n===2&&(f="i, coords[1]");let d=`getUpdates(${f})`,g="";c&&(g="coords[0], coords[1]");let h=`getDefaultValue(${g})`,x=e>1?"strides[j]":"strides",b=e>1?"strides[j + 1]":"strides";this.userCode=`
        ${l} strides = ${l}(${s});

        void main() {
          ${u} coords = getOutputCoords();
          vec4 sum = vec4(0.);
          vec4 found = vec4(0.);
          for (int i = 0; i < ${t}; i+=2) {
            ivec2 flattenedIndex = ivec2(0);
            for (int j = 0; j < ${e}; j+=2) {
              ivec4 index = round(${m});
              flattenedIndex += index.xz * ${x};
              if (j + 1 < ${e}) {
                flattenedIndex += index.yw * ${b};
              }
            }
            if (flattenedIndex[0] == coords[0] || flattenedIndex[1] == coords[0] ||
                flattenedIndex[0] == coords[0] + 1 || flattenedIndex[1] == coords[0] + 1) {
              vec4 updVals = ${d};
              if (flattenedIndex[0] == coords[0]) {
                sum.xy += updVals.xy;
                found.xy = vec2(1.);
              } else if (flattenedIndex[0] == coords[0] + 1) {
                sum.zw += updVals.xy;
                found.zw = vec2(1.);
              }
              if (flattenedIndex[1] == coords[0]) {
                sum.xy += updVals.zw;
                found.xy = vec2(1.);
              } else if (flattenedIndex[1] == coords[0] + 1) {
                sum.zw += updVals.zw;
                found.zw = vec2(1.);
              }
            }
          }
          setOutput(mix(${h}, sum, found));
        }
      `}};function LW(r){let{inputs:t,backend:e,attrs:o}=r,{indices:n,updates:s}=t,{shape:a}=o,{sliceRank:i,numUpdates:c,sliceSize:l,strides:u,outputSize:p}=I.calculateShapes(s,n,a),m=[p/l,l];if(p===0)return e.makeTensorInfo(a,n.dtype);let f=K({inputs:{x:n},backend:e,attrs:{shape:[c,i]}}),d=K({inputs:{x:s},backend:e,attrs:{shape:[c,l]}}),g=e.makeTensorInfo([],"float32",new Float32Array([0])),h;D().getBool("WEBGL_PACK")?h=new Um(c,i,f.shape.length,d.shape.length,u,m):h=new Mo(c,i,f.shape.length,d.shape.length,u,m);let x=e.runWebGLProgram(h,[d,f,g],d.dtype),b=K({inputs:{x},backend:e,attrs:{shape:a}});return e.disposeIntermediateTensorInfo(f),e.disposeIntermediateTensorInfo(d),e.disposeIntermediateTensorInfo(x),e.disposeIntermediateTensorInfo(g),b}var Lk={kernelName:Va,backendName:"webgl",kernelFunc:LW};var Hm=class{constructor(t,e,o,n){this.variableNames=["sortedSequence","values"],this.customUniforms=[{name:"numInputs",type:"int"}],this.outputShape=[t,o];let s="while (left < right) {",a=`for (int i = 0; i < ${Math.ceil(Math.log2(e+1))}; ++i) { if (left >= right) break;`,i=D().getNumber("WEBGL_VERSION")===2?s:a,c=n==="left"?"<":"<=";this.userCode=`
       int findBound(int batch, float value) {
         int left = 0;
         int right = numInputs;
         int mid;
         ${i}
           mid = (left + right) / 2;
           if (getSortedSequence(batch, mid) ${c} value) {
             left = mid + 1;
           } else {
             right = mid;
           }
         }
         return right;
       }

       void main() {
         ivec2 coords = getOutputCoords();
         int batch = coords[0];
         int valueIndex = coords[1];

         float value = getValues(batch, valueIndex);

         setOutput(float(findBound(batch, value)));
       }
     `}};function BW(r){let{inputs:t,backend:e,attrs:o}=r,{sortedSequence:n,values:s}=t,{side:a}=o,i=new Hm(n.shape[0],n.shape[1],s.shape[1],a),c=[[n.shape[1]]];return e.runWebGLProgram(i,[n,s],"int32",c)}var Bk={kernelName:za,backendName:"webgl",kernelFunc:BW};var Km=class{constructor(t,e,o){this.variableNames=["c","a","b"],this.outputShape=e;let n,s;if(o>4)throw Error(`Where for rank ${o} is not yet supported`);if(o===1)s="resRC",n="resRC";else{let i=["resRC.x","resRC.y","resRC.z","resRC.w"],c=[],l=[];for(let u=0;u<e.length;u++)l.push(`${i[u]}`),u<t&&c.push(`${i[u]}`);n=c.join(),s=l.join()}let a=mt(o);this.userCode=`
      void main() {
        ${a} resRC = getOutputCoords();
        float cVal = getC(${n});
        if (cVal >= 1.0) {
          setOutput(getA(${s}));
        } else {
          setOutput(getB(${s}));
        }
      }
    `}};function VW(r){let{inputs:t,backend:e}=r,{condition:o,t:n,e:s}=t,a=new Km(o.shape.length,n.shape,n.shape.length);return e.runWebGLProgram(a,[o,n,s],te(n.dtype,s.dtype))}var Vk={kernelName:Wa,backendName:"webgl",kernelFunc:VW};var MW=`
  // Stable and Attracting Fixed Point (0, 1) for Normalized Weights.
  // see: arxiv.org/abs/1706.02515
  float scaleAlpha = ${I.SELU_SCALEALPHA};
  float scale = ${I.SELU_SCALE};
  return (x >= 0.0) ? scale * x : scaleAlpha * (exp(x) - 1.0);
`,zW=nt({opSnippet:MW}),Mk={kernelName:Rn,backendName:"webgl",kernelFunc:zW};var WW=hr+`
  return 1.0 / (1.0 + exp(-1.0 * x));
`,GW=`
  vec4 result = 1.0 / (1.0 + exp(-1.0 * x));
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,UW=nt({opSnippet:WW,packedOpSnippet:GW,cpuKernelImpl:hI}),zk={kernelName:_n,backendName:"webgl",kernelFunc:UW};var HW=`
  if (isnan(x)) { return 0.0; }
  return sign(x);
`,KW=nt({opSnippet:HW}),Wk={kernelName:Dn,backendName:"webgl",kernelFunc:KW};var qW=hr+`
  return sin(x);
`,jW=`
  vec4 result = sin(x);
  bvec4 isNaN = isnan(x);
  ${je}
  return result;
`,XW=nt({opSnippet:qW,packedOpSnippet:jW}),Gk={kernelName:"Sin",backendName:"webgl",kernelFunc:XW};var YW=`
  float e2x = exp(x);
  return (e2x - 1.0 / e2x) / 2.0;
`,ZW=nt({opSnippet:YW}),Uk={kernelName:An,backendName:"webgl",kernelFunc:ZW};var QW=`
  float epsilon = 1.1920928955078125e-7;
  float threshold = log(epsilon) + 2.0;

  bool too_large = x > -threshold;
  bool too_small = x < threshold;

  float result;
  float exp_x = exp(x);

  if (too_large){
    result = x;
  }
  else if (too_small){
    result = exp_x;
  }
  else{
    result = log(exp_x + 1.0);
  }
  return result;
`,JW=nt({opSnippet:QW}),Hk={kernelName:Fn,backendName:"webgl",kernelFunc:JW};var tG=r=>{let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{blockShape:s,paddings:a}=o;y.assert(n.shape.length<=4,()=>"spaceToBatchND for rank > 4 with a WebGL backend not implemented yet");let i=s.reduce((x,b)=>x*b),c=[[0,0]];c.push(...a);for(let x=1+s.length;x<n.shape.length;++x)c.push([0,0]);let l=[],u=og({inputs:{x:n},backend:e,attrs:{paddings:c,constantValue:0}}),p=I.getReshaped(u.shape,s,i,!1),m=I.getPermuted(p.length,s.length,!1),f=I.getReshapedPermuted(u.shape,s,i,!1),d=K({inputs:{x:u},backend:e,attrs:{shape:p}}),g=Pt({inputs:{x:d},backend:e,attrs:{perm:m}}),h=K({inputs:{x:g},backend:e,attrs:{shape:f}});return l.push(u),l.push(d),l.push(g),l.forEach(x=>e.disposeIntermediateTensorInfo(x)),h},Kk={kernelName:Ua,backendName:"webgl",kernelFunc:tG};function eG(r){let{inputs:t,backend:e}=r,{indices:o,values:n,denseShape:s,defaultValue:a}=t;if(s.shape.length!==1)throw new Error(`Dense shape must be a vector, saw:
         ${s.shape}`);if(o.shape.length!==2)throw new Error(`Indices must be a matrix, saw:
         ${o.shape}`);if(n.shape.length!==1)throw new Error(`Values must be a vector, saw:
         ${n.shape}`);if(a.shape.length!==0)throw new Error(`Default value must be a scalar, saw:
        ${a.shape}`);let i=e.readSync(o.dataId),c=e.readSync(n.dataId),l=e.readSync(s.dataId),u=e.readSync(a.dataId)[0],[p,m,f,d,g]=xI(i,o.shape,o.dtype,c,n.dtype,l,u);return[e.makeTensorInfo(m,o.dtype,p),e.makeTensorInfo([m[0]],n.dtype,f),e.makeTensorInfo([d.length],"bool",new Uint8Array(d.map(h=>Number(h)))),e.makeTensorInfo([g.length],o.dtype,new Int32Array(g))]}var qk={kernelName:qa,backendName:"webgl",kernelFunc:eG};function rG(r){let{inputs:t,backend:e}=r,{inputIndices:o,inputShape:n,newShape:s}=t;if(o.shape.length!==2)throw new Error(`Input indices should be a matrix but received shape ${o.shape}`);if(n.shape.length!==1)throw new Error(`Input shape should be a vector but received shape ${n.shape}`);if(s.shape.length!==1)throw new Error(`Target shape should be a vector but received shape ${s.shape}`);let a=Array.from(e.readSync(n.dataId)),i=e.readSync(o.dataId),c=Array.from(e.readSync(s.dataId)),[l,u,p]=yI(i,o.shape,o.dtype,a,c);return[e.makeTensorInfo(u,o.dtype,l),e.makeTensorInfo([p.length],s.dtype,new Int32Array(p))]}var jk={kernelName:ja,backendName:"webgl",kernelFunc:rG};function oG(r){let{inputs:t,backend:e}=r,{data:o,indices:n,segmentIds:s}=t;if(o.shape.length<1)throw new Error("Data should be at least 1 dimensional but received scalar");if(n.shape.length!==1)throw new Error(`Indices should be a vector but received shape
              ${n.shape}`);if(s.shape.length!==1)throw new Error(`Segment ids should be a vector but received shape
              ${s.shape}`);let a=e.readSync(o.dataId),i=e.readSync(n.dataId),c=e.readSync(s.dataId),[l,u]=kp(a,o.shape,o.dtype,i,c,!0);return e.makeTensorInfo(u,o.dtype,l)}var Xk={kernelName:Xa,backendName:"webgl",kernelFunc:oG};function nG(r){let{inputs:t,backend:e}=r,{data:o,indices:n,segmentIds:s}=t;if(o.shape.length<1)throw new Error("Data should be at least 1 dimensional but received scalar");if(n.shape.length!==1)throw new Error(`Indices should be a vector but received shape
             ${n.shape}`);if(s.shape.length!==1)throw new Error(`Segment ids should be a vector but received shape
             ${s.shape}`);let a=e.readSync(o.dataId),i=e.readSync(n.dataId),c=e.readSync(s.dataId),[l,u]=kp(a,o.shape,o.dtype,i,c);return e.makeTensorInfo(u,o.dtype,l)}var Yk={kernelName:Ya,backendName:"webgl",kernelFunc:nG};function sG(r){let{inputs:t,backend:e,attrs:o}=r,{sparseIndices:n,sparseValues:s,defaultValue:a}=t,{outputShape:i}=o,{sliceRank:c,numUpdates:l,sliceSize:u,strides:p,outputSize:m}=I.calculateShapes(s,n,i),f=!1;if(s.dtype==="string"){let x=e.bufferSync(n),b=e.bufferSync(s),N=y.decodeString(e.readSync(a.dataId)[0]),w=dI(x,b,i,m,u,l,c,p,N,f);return e.makeTensorInfo(i,w.dtype,w.values)}let d=new Mo(l,c,n.shape.length,s.shape.length,p,[m,1],f),g=e.runWebGLProgram(d,[s,n,a],s.dtype),h=K({inputs:{x:g},backend:e,attrs:{shape:i}});return e.disposeIntermediateTensorInfo(g),h}var Zk={kernelName:Za,backendName:"webgl",kernelFunc:sG};function aG(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{numOrSizeSplits:s,axis:a}=o,i=y.parseAxisParam(a,n.shape)[0],c=I.prepareSplitSize(n,s,i),l=n.shape.length,u=new Array(l).fill(0),p=n.shape.slice();return c.map(m=>{let f=[...p];f[i]=m;let d=Tr({inputs:{x:n},backend:e,attrs:{begin:u,size:f}});return u[i]+=m,d})}var Qk={kernelName:Ha,backendName:"webgl",kernelFunc:aG};var Jk="return sqrt(x);",iG=nt({opSnippet:Jk,packedOpSnippet:Jk,cpuKernelImpl:bI}),tE={kernelName:On,backendName:"webgl",kernelFunc:iG};var cG="return x * x;",lG=nt({opSnippet:cG}),eE={kernelName:xl,backendName:"webgl",kernelFunc:lG};var rE="return (a - b) * (a - b);",uG=Rt({opSnippet:rE,packedOpSnippet:rE}),oE={kernelName:Pn,backendName:"webgl",kernelFunc:uG};function pG(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t;if(n.dtype!=="string")throw new Error("Input must be of datatype string");let s=e.readSync(n.dataId),a=I.fromUint8ToStringArray(s),i=CI(a,"string",o);return e.makeTensorInfo(n.shape,"string",i)}var nE={kernelName:Ln,backendName:"webgl",kernelFunc:pG};function mG({inputs:r,attrs:t,backend:e}){let{x:o}=r,n=oe+`
    return x > 0.0 ? 1.0 : float(${t.alpha});
  `,s=new de(o.shape,n);return e.runWebGLProgram(s,[o],o.dtype)}var sE={kernelName:Vn,backendName:"webgl",kernelFunc:mG};var qm=class{constructor(t,e,o){this.variableNames=["x"],this.outputShape=o;let n=o.length,s=mt(o.length),a=mt(o.length),i="";if(n===1)i="coords * strides + begin";else{let c=0;i=o.map((l,u)=>(c++,o.length===1?`coords * strides[${u}] + begin[${u}]`:`coords[${c-1}] * strides[${u}] + begin[${u}]`)).join(",")}this.userCode=`
      ${s} begin = ${s}(${t});
      ${s} strides = ${s}(${e});

      void main() {
        ${a} coords = getOutputCoords();
        setOutput(getX(${i}));
      }
    `}};function fG(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{begin:s,end:a,strides:i,beginMask:c,endMask:l,ellipsisMask:u,newAxisMask:p,shrinkAxisMask:m}=o,{finalShapeSparse:f,finalShape:d,isIdentity:g,sliceDim0:h,isSimpleSlice:x,begin:b,end:N,strides:w}=ie.sliceInfo(n.shape,s,a,i,c,l,u,p,m),E;if(g)E=K({inputs:{x:n},backend:e,attrs:{shape:d}});else if(h||x){y.assert(n.shape.length>=1,()=>`Input must have rank at least 1, got: ${n.shape.length}`);let R=ie.computeOutShape(b,N,w),A=Tr({inputs:{x:n},backend:e,attrs:{begin:b,size:R}});E=K({inputs:{x:A},backend:e,attrs:{shape:d}}),e.disposeIntermediateTensorInfo(A)}else if(e.shouldExecuteOnCPU([n])){let A=e.readSync(n.dataId),_=rt(n.shape,n.dtype,A),F=SI(f,_,w,b);E=e.makeTensorInfo(d,n.dtype,F.values)}else{let A=new qm(b,w,f);E=e.runWebGLProgram(A,[n],n.dtype)}let $=K({inputs:{x:E},backend:e,attrs:{shape:d}});return e.disposeIntermediateTensorInfo(E),$}var aE={kernelName:Qa,backendName:"webgl",kernelFunc:fG};function dG(r){let{inputs:t,backend:e,attrs:o}=r,{separator:n,nGramWidths:s,leftPad:a,rightPad:i,padWidth:c,preserveShortSequences:l}=o,{data:u,dataSplits:p}=t,m=e.readSync(u.dataId),f=e.readSync(p.dataId),[d,g]=wI(m,f,n,s,a,i,c,l);return[e.makeTensorInfo([d.length],"string",d),e.makeTensorInfo(p.shape,"int32",g)]}var iE={kernelName:Ja,backendName:"webgl",kernelFunc:dG};function hG(r){let{inputs:t,backend:e,attrs:o}=r,{skipEmpty:n}=o,{input:s,delimiter:a}=t;if(s.dtype!=="string")throw new Error("Input must be of datatype string");if(s.shape.length!==1)throw new Error(`Input must be a vector, got shape: ${s.shape}`);if(a.shape.length!==0)throw new Error(`Delimiter must be a scalar, got shape: ${a.shape}`);let i=e.readSync(s.dataId),c=e.readSync(a.dataId)[0],[l,u,p]=NI(i,c,n),m=u.length;return[e.makeTensorInfo([m,2],"int32",l),e.makeTensorInfo([m],"string",u),e.makeTensorInfo([2],"int32",new Int32Array(p))]}var cE={kernelName:ti,backendName:"webgl",kernelFunc:hG};function gG(r){let{inputs:t,backend:e,attrs:o}=r,{numBuckets:n}=o,{input:s}=t;if(s.dtype!=="string")throw new Error("Input must be of datatype string");if(n<=0)throw new Error("Number of buckets must be at least 1");let a=e.readSync(s.dataId),i=TI(a,n);return e.makeTensorInfo(s.shape,"int32",i)}var lE={kernelName:ei,backendName:"webgl",kernelFunc:gG};var xG="return tan(x);",yG=nt({opSnippet:xG}),uE={kernelName:"Tan",backendName:"webgl",kernelFunc:yG};var bG=`
  float e2x = exp(-2.0 * abs(x));
  return sign(x) * (1.0 - e2x) / (1.0 + e2x);
`,CG=nt({opSnippet:bG}),pE={kernelName:Bn,backendName:"webgl",kernelFunc:CG};function SG(r){let{inputs:t,backend:e,attrs:o}=r,{tensor:n,indices:s,updates:a}=t,{}=o,{sliceRank:i,numUpdates:c,sliceSize:l,strides:u,outputSize:p}=I.calculateShapes(a,s,n.shape),m=[p/l,l];if(p===0)return e.makeTensorInfo(n.shape,s.dtype);let f=K({inputs:{x:s},backend:e,attrs:{shape:[c,i]}}),d=K({inputs:{x:a},backend:e,attrs:{shape:[c,l]}}),g=K({inputs:{x:n},backend:e,attrs:{shape:m}}),h=new Mo(c,i,f.shape.length,d.shape.length,u,m,!1,!0),x=e.runWebGLProgram(h,[d,f,g],g.dtype),b=K({inputs:{x},backend:e,attrs:{shape:n.shape}});return e.disposeIntermediateTensorInfo(f),e.disposeIntermediateTensorInfo(d),e.disposeIntermediateTensorInfo(g),e.disposeIntermediateTensorInfo(x),b}var mE={kernelName:Ma,backendName:"webgl",kernelFunc:SG};var jm=class{constructor(t,e){this.variableNames=["A"];let o=new Array(t.length);for(let a=0;a<o.length;a++)o[a]=t[a]*e[a];this.outputShape=o,this.rank=o.length;let n=mt(this.rank),s=wG(t);this.userCode=`
      void main() {
        ${n} resRC = getOutputCoords();
        setOutput(getA(${s}));
      }
    `}};function wG(r){let t=r.length;if(t>5)throw Error(`Tile for rank ${t} is not yet supported`);if(t===1)return`imod(resRC, ${r[0]})`;let e=["resRC.x","resRC.y","resRC.z","resRC.w","resRC.u"],o=[];for(let n=0;n<r.length;n++)o.push(`imod(${e[n]}, ${r[n]})`);return o.join()}function sg(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{reps:s}=o;if(n.dtype==="string"||n.shape.length>5){let c=e.readSync(n.dataId),l=n.dtype==="string"?c.map(m=>y.decodeString(m)):c,u=rt(n.shape,n.dtype,l),p=vI(u,s);return e.makeTensorInfo(p.shape,p.dtype,p.values)}let a=new jm(n.shape,s);return e.runWebGLProgram(a,[n],n.dtype)}var fE={kernelName:yo,backendName:"webgl",kernelFunc:sg};var Xm=class{constructor(t){this.variableNames=["x","indices"],this.customUniforms=[{name:"n",type:"int"},{name:"firstPass",type:"int"},{name:"negativeInf",type:"float"},{name:"dir",type:"int"},{name:"inc",type:"int"}],this.outputShape=t,this.userCode=`
       void main() {
         ivec2 coords = getOutputCoords();
         int batch = coords[0];
         int elemIdx = coords[1];

         // We compare elements pair-wise within a group of size 2 * inc.
         // The comparing rule for each group alternates between ascending
         // and descending. Within each group, we compare each pair at
         // positions i and i+inc. To decide whether an element at position i
         // is x0 or x1, we mod it by 2 * inc, if the result is smaller than
         // inc, it is in the first half of the group, we denote it as x0,
         // otherwise we denote it as x1.
         // For example, as shown in the Bitonic top K paper referenced above,
         // Figure5(a) shows that element[1] is in the
         // second half of the group when group size is 2, but it is in the
         // first half of the group when group size is 4.

         bool isFirstInPair = imod(elemIdx, 2 * inc) < inc;
         int i = isFirstInPair ? elemIdx : elemIdx - inc;

         int i0 = firstPass == 1 ? i : int(getIndices(batch, i));
         int i1 = firstPass == 1 ? i + inc : int(getIndices(batch, i + inc));
         float x0 = i0 < n ? getX(batch, i0) : negativeInf;
         float x1 = i1 < n ? getX(batch, i1) : negativeInf;

         // Denotes which direction indices are in (ascending or descending).
         bool reverse = imod(elemIdx, 2 * dir) >= dir;
         bool isGreater = x0 > x1 || (x0 == x1 && i1 > i0);
         if (reverse == isGreater) { // Elements in opposite order of direction
           int iTemp = i0;
           i0 = i1;
           i1 = iTemp;
         }
         if (isFirstInPair) {
            setOutput(float(i0));
         } else {
            setOutput(float(i1));
         }
       }
     `}},Ym=class{constructor(t){this.variableNames=["x","indices"],this.customUniforms=[{name:"n",type:"int"},{name:"firstPass",type:"int"},{name:"k",type:"int"}],this.outputShape=t,this.userCode=`
    void main() {
         // Takes max of indices (0, k), (1, k + 1), (2, k + 2) ...
         ivec2 coords = getOutputCoords();
         int batch = coords[0];
         int elemIdx = coords[1];

         // The output size is half of the previous size.
         // If the previous sequence is | | | | _ _ _ _  | | | |  _ _ _ _ (k=4),
         // we only need to output the indices at positions |, the indices at
         // positions _ can be thrown away, see Figure5(b) After Phase 2
         // (Merge phase) in the Bitonic Top K paper referenced above.
         // For example, the paper shows we only need to output the orange bars.
         // The output sequence should look like this | | | | | | | |.
         // Because the sequence is halved, to map the output index back
         // to the previous sequence to find the corresponding value,
         // we need to double the index. When we double the index,
         // we basically interpolate a position, so 2i looks like
         // | _ | _ | _ | _ | _ | _ | _. We move the | to the first k position
         // of each 2k positions by - elemIdx % k. E.g. for output at
         // index 4,5,6,7, we want to get the corresponding element at
         // original index 8,9,10,11, for output at index 8,9,10,11,
         // we want to get the corresponding element at original index
         // 16,17,18,19, so on and so forth.

         int i = elemIdx < k ? elemIdx : (elemIdx * 2 - imod(elemIdx, k));
         int i0 = firstPass == 1 ? i : int(getIndices(batch, i));
         int i1 = firstPass == 1 ? i + k : int(getIndices(batch, i + k));

         float x0 = getX(batch, i0);
         float x1 = i1 < n ? getX(batch, i1) : x0;

         setOutput(x0 >= x1 ? float(i0) : float(i1));
       }
     `}};function Ts(r,t){t!==null&&r.disposeIntermediateTensorInfo(t)}function dE(r){let t=1;for(;t<r;)t*=2;return t}function NG(r){let{inputs:t,backend:e,attrs:o}=r,{x:n}=t,{k:s,sorted:a}=o,i=D().getNumber("TOPK_LAST_DIM_CPU_HANDOFF_SIZE_THRESHOLD"),c=D().getNumber("TOPK_K_CPU_HANDOFF_THRESHOLD"),l=n.shape,u=l[l.length-1];if(e.shouldExecuteOnCPU([n])||u<i||s>c){let F=e.readSync(n.dataId),[O,L]=kI(F,l,n.dtype,s,a);return[e.makeTensorInfo(O.shape,O.dtype,O.values),e.makeTensorInfo(L.shape,L.dtype,L.values)]}if(s===0)return l[l.length-1]=0,[e.makeTensorInfo(l,n.dtype,[]),e.makeTensorInfo(l,"int32",[])];if(u===1)return[n,co({attrs:{shape:l,dtype:"int32",value:0},backend:e})];let p=e.texData.get(n.dataId),m=p!==null&&p.isPacked,f=m?e.unpackTensor(n):n,g=y.sizeFromShape(l)/u,h=K({inputs:{x:f},attrs:{shape:[g,u]},backend:e});m&&Ts(e,f);let x=dE(s),b=dE(u),N=null,w=()=>N===null?[h,h]:[h,N],E=(F,O,L)=>{let B=w(),M=new Xm(L),G=[[u],[N===null?1:0],[Number.NEGATIVE_INFINITY],[F],[O]],U=N;N=e.runWebGLProgram(M,B,"int32",G),Ts(e,U)};for(let F=1;F<x;F*=2){let O=F*2;for(let L=F;L>=1;L/=2)E(O,L,[g,b])}for(let F=b;F>x;F/=2){let O=w(),L=new Ym([g,F/2]),M=[[u],[N===null?1:0],[x]],V=N;N=e.runWebGLProgram(L,O,"int32",M),Ts(e,V);let G=x/2,U=G*2;for(let z=G;z>=1;z/=2)E(U,z,N.shape)}let $=N;N=Tr({inputs:{x:N},backend:e,attrs:{begin:0,size:[g,s]}}),Ts(e,$);let R=Qh({inputs:{x:h,indices:N},backend:e,attrs:{axis:1,batchDims:1}});Ts(e,h);let A=l.slice(0,-1);A.push(s),$=N,N=K({inputs:{x:N},attrs:{shape:A},backend:e}),Ts(e,$);let _=R;return R=K({inputs:{x:R},attrs:{shape:A},backend:e}),Ts(e,_),[R,N]}var hE={kernelName:ri,backendName:"webgl",kernelFunc:NG};var Zm=class{constructor(t,e,o,n,s,a){this.variableNames=["Image","Transforms"],this.outputShape=a;let i=o==="nearest"?1:2,c;switch(n){case"constant":c=1;break;case"reflect":c=2;break;case"wrap":c=3;break;case"nearest":c=4;break;default:c=1;break}this.userCode=`
            float mapCoord(float outCoord, float len) {
              float inCoord = outCoord;
              if(${c} == 2) {
                if (inCoord < 0.0) {
                  if (len <= 1.0) {
                    inCoord = 0.0;
                  } else {
                    float sz2 = 2.0 * len;
                    if (inCoord < sz2) {
                      inCoord = sz2 * float(int(float(-inCoord / sz2))) +
                      inCoord;
                    }
                    inCoord = inCoord < -len ? inCoord + sz2 : -inCoord - 1.0;
                  }
                } else if (inCoord > len - 1.0) {
                  if (len <= 1.0) {
                    inCoord = 0.0;
                  } else {
                    float sz2 = 2.0 * len;
                    inCoord -= sz2 * float(int(float(inCoord / sz2)));
                    if (inCoord >= len) {
                      inCoord = sz2 - inCoord - 1.0;
                    }
                  }
                }
                return clamp(inCoord, 0.0, len - 1.0);
              } else if (${c} == 3) {
                if (inCoord < 0.0) {
                  if (len <= 1.0) {
                    inCoord = 0.0;
                  } else {
                    float sz = len - 1.0;
                    inCoord += len * (float(int(float(-inCoord / sz))) + 1.0);
                  }
                } else if (inCoord > len - 1.0) {
                  if (len <= 1.0) {
                    inCoord = 0.0;
                  } else {
                    float sz = len - 1.0;
                    inCoord -= len * float(int(float(inCoord / sz)));
                  }
                }
                return clamp(inCoord, 0.0, len - 1.0);
              } else if (${c} == 4) {
                return clamp(outCoord, 0.0, len - 1.0);
              } else {
                return outCoord;
              }
            }

            float readWithFillValue(int batch, int coordY, int coordX,
              int channel) {
              float outputValue;
              if (0 <= coordY && coordY < ${t} && 0 <= coordX && coordX < ${e}) {
                  outputValue = getImage(batch, coordY, coordX, channel);
              } else {
                outputValue = float(${s});
              }
              return outputValue;
            }

            void main() {
              ivec4 coords = getOutputCoords();
              float outputValue;
              int batch = coords[0];
              int x = coords[2];
              int y = coords[1];
              int channel = coords[3];
              float xf = float(x);
              float yf = float(y);
              float a1 = getTransforms(batch, 0);
              float a2 = getTransforms(batch, 1);
              float a3 = getTransforms(batch, 2);
              float b1 = getTransforms(batch, 3);
              float b2 = getTransforms(batch, 4);
              float b3 = getTransforms(batch, 5);
              float c1 = getTransforms(batch, 6);
              float c2 = getTransforms(batch, 7);
              float projection = c1 * xf + c2 * yf + 1.0;
              if (projection == 0.0) {
                outputValue = float(${s});
              } else {
                float inX = (a1 * xf + a2 * yf + a3) / projection;
                float inY = (b1 * xf + b2 * yf + b3) / projection;
                float mapX = mapCoord(inX, float(${e}));
                float mapY = mapCoord(inY, float(${t}));

                if (${i} == 1) {
                  int coordY = int(round(mapY));
                  int coordX = int(round(mapX));
                  outputValue = readWithFillValue(batch, coordY, coordX,
                    channel);
                } else {
                  float yFloor = floor(mapY);
                  float xFloor = floor(mapX);
                  float yCeil = yFloor + 1.0;
                  float xCeil = xFloor + 1.0;
                  float valueYFloor = (xCeil - mapX) *
                  readWithFillValue(batch, int(yFloor), int(xFloor), channel) +
                  (mapX - xFloor) *
                  readWithFillValue(batch, int(yFloor), int(xCeil), channel);
                  float valueYCeil = (xCeil - mapX) *
                  readWithFillValue(batch, int(yCeil), int(xFloor), channel) +
                  (mapX - xFloor) *
                  readWithFillValue(batch, int(yCeil), int(xCeil), channel);
                  outputValue = (yCeil - mapY) * valueYFloor +
                  (mapY - yFloor) * valueYCeil;
                }
              }
              setOutput(outputValue);
            }
        `}};function TG(r){let{inputs:t,backend:e,attrs:o}=r,{image:n,transforms:s}=t,{interpolation:a,fillMode:i,fillValue:c,outputShape:l}=o,[u,p,m,f]=n.shape,[d,g]=l??[p,m],h=[u,d,g,f],x=new Zm(p,m,a,i,c,h);return e.runWebGLProgram(x,[n,s],"float32")}var gE={kernelName:oi,backendName:"webgl",kernelFunc:TG};function IG(r){let{inputs:t,attrs:e,backend:o}=r,{axis:n}=e,{x:s}=t;Gr(s,"unique"),console.warn("WARNING: ","UI might be locked temporarily as data is being downloaded");let a=o.readSync(s.dataId),{outputValues:i,outputShape:c,indices:l}=EI(a,n,s.shape,s.dtype);return[o.makeTensorInfo(c,s.dtype,i),o.makeTensorInfo([l.length],"int32",l)]}var xE={kernelName:ni,backendName:"webgl",kernelFunc:IG};function vG(r){let{inputs:t,backend:e,attrs:o}=r,{value:n}=t,{axis:s}=o;s<0&&(s+=n.shape.length);let a=n,i=a.shape.length,c=n.shape[s],l=new Array(i-1),u=0;for(let g=0;g<i;g++)g!==s&&(l[u++]=a.shape[g]);let p=[],m=new Array(i).fill(0),f=a.shape.slice();f[s]=1;let d=new Array(c);for(let g=0;g<d.length;g++){m[s]=g;let h=Tr({inputs:{x:a},backend:e,attrs:{begin:m,size:f}}),x=K({inputs:{x:h},backend:e,attrs:{shape:l}});d[g]=x,p.push(h)}return p.forEach(g=>e.disposeIntermediateTensorInfo(g)),d}var yE={kernelName:si,backendName:"webgl",kernelFunc:vG};var Qm=class{constructor(t,e){this.variableNames=["x","segmentIds"];let o=t.windowSize,n=t.batchSize,s=t.inSize,a=t.numSegments,i=a*Math.ceil(s/o);this.outputShape=[n,i];let c="0.0",l="sumValue",u=Math.floor(o/4)*4,p=o%4,m=`
        sumValue += dot(values, segFilter);
    `,f="";s%o>0&&(f=`
        if (inIdx < 0 || inIdx >= ${s}) {
          return initializationValue;
        }
      `);let d="";s%o>0&&(d=`
        if (inIdx < 0 || inIdx >= ${s}) {
          return -1.0;
        }
      `),this.userCode=`
      const float initializationValue = ${c};

      float getValue(int batch, int inIdx) {
        ${f}
        return getX(batch, inIdx);
      }

      float getSegmentIdAtIndex(int inIdx) {
        ${d}
        return getSegmentIds(inIdx);
      }

      void main() {
        ivec2 coords = getOutputCoords();
        int batch = coords[0];
        int outIdx = coords[1];
        int inOffset = int(floor(float(outIdx) / float(
          ${a})) * float(${o}));
        int currentSeg = int(mod(float(outIdx), float(${a})));

        float sumValue = 0.0;

        for (int i = 0; i < ${u}; i += 4) {
          int inIdx = inOffset + i;
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2),
            getValue(batch, inIdx + 3)
          );

          vec4 segFilter = vec4(
            int(getSegmentIdAtIndex(inIdx)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 1)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 2)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 3)) == currentSeg ? 1 : 0
          );

          ${m}
        }

        int inIdx = inOffset + ${u};
        if (${p===1}) {
          vec4 values = vec4(
            getValue(batch, inIdx),
            initializationValue,
            initializationValue,
            initializationValue
          );

          int inIdxSeg = int(getSegmentIdAtIndex(inIdx));

          vec4 segFilter = vec4(
            int(getSegmentIdAtIndex(inIdx)) == currentSeg ? 1 : 0,
            0,
            0,
            0
          );

          ${m}
        } else if (${p===2}) {
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            initializationValue,
            initializationValue
          );

          vec4 segFilter = vec4(
            int(getSegmentIdAtIndex(inIdx)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 1)) == currentSeg ? 1 : 0,
              0,
              0
          );

          ${m}
        } else if (${p===3}) {
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2),
            initializationValue
          );

          vec4 segFilter = vec4(
            int(getSegmentIdAtIndex(inIdx)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 1)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 2)) == currentSeg ? 1 : 0,
            0
          );

          ${m}
        }
        setOutput(${l});
      }
    `}};function kG(r){let{inputs:t,backend:e,attrs:o}=r,{x:n,segmentIds:s}=t,{numSegments:a}=o,i=n.shape.length,c=[],l=0,u=I.getAxesPermutation([l],i),p=n;u!=null&&(p=Pt({inputs:{x:n},backend:e,attrs:{perm:u}}),c.push(p),l=I.getInnerMostAxes(1,i)[0]);let m=I.segment_util.computeOutShape(p.shape,l,a),f=y.sizeFromShape([p.shape[l]]),d=K({inputs:{x:p},backend:e,attrs:{shape:[-1,f]}});c.push(d);let g=jn(n.dtype),h=(w,E,$,R,A)=>{let _=w.shape[0],F=w.shape[1],O=I.segment_util.segOpComputeOptimalWindowSize(F,A),L={windowSize:O,inSize:F,batchSize:_,numSegments:A},B=new Qm(L,E),M=e.compileAndRun(B,[w,$],R);if(c.push(M),M.shape[1]===A)return M;let V=ng({backend:e,attrs:{start:0,stop:A,step:1,dtype:"float32"}}),G=sg({inputs:{x:V},backend:e,attrs:{reps:[F/O]}});return c.push(V),c.push(G),h(M,E,G,R,A)},x=h(d,"unsortedSegmentSum",s,g,a),b=K({inputs:{x},backend:e,attrs:{shape:m}}),N=b;if(u!=null){c.push(b);let w=I.getUndoAxesPermutation(u);N=Pt({inputs:{x:N},backend:e,attrs:{perm:w}})}return c.forEach(w=>e.disposeIntermediateTensorInfo(w)),N}var bE={kernelName:ai,backendName:"webgl",kernelFunc:kG};var EG=[ev,ov,nv,sv,iv,cv,lv,uv,fv,dv,hv,gv,xv,yv,bv,Cv,Sv,wv,Nv,Tv,Iv,kv,Ev,$v,Rv,Fv,Pv,Lv,HI,Vv,zv,Wv,Gv,Uv,Hv,Kv,qv,jv,Xv,Yv,Jv,t1,e1,r1,o1,n1,s1,a1,i1,c1,l1,u1,p1,m1,f1,d1,g1,x1,y1,b1,S1,w1,N1,T1,I1,v1,k1,E1,$1,UI,R1,Mv,A1,D1,_1,KI,F1,O1,P1,L1,B1,V1,M1,z1,W1,G1,H1,K1,q1,j1,X1,Y1,Q1,tk,ek,rk,ok,nk,lk,XI,uk,pk,mk,fk,Av,dk,xk,yk,bk,Ck,qI,Sk,wk,Nk,Tk,Ik,Dv,sk,vk,kk,Ek,ZI,$k,Rk,Ak,Dk,_k,Fk,Ok,Pk,Lk,Bk,Vk,Mk,zk,Wk,Gk,Uk,vv,ck,Hk,Kk,qk,jk,Xk,Yk,Zk,Qk,tE,eE,oE,nE,sE,aE,iE,cE,lE,ik,JI,uE,pE,mE,fE,hE,gE,tv,xE,yE,bE,hk];for(let r of EG)bl(r);var $G=D();$G.registerFlag("KEEP_INTERMEDIATE_TENSORS",()=>!1,r=>{r&&console.warn("Keep intermediate tensors is ON. This will print the values of all intermediate tensors during model inference. Not all models support this mode. For details, check e2e/benchmarks/ model_config.js. This significantly impacts performance.")});var Me;(function(r){r[r.DT_INVALID=0]="DT_INVALID",r[r.DT_FLOAT=1]="DT_FLOAT",r[r.DT_DOUBLE=2]="DT_DOUBLE",r[r.DT_INT32=3]="DT_INT32",r[r.DT_UINT8=4]="DT_UINT8",r[r.DT_INT16=5]="DT_INT16",r[r.DT_INT8=6]="DT_INT8",r[r.DT_STRING=7]="DT_STRING",r[r.DT_COMPLEX64=8]="DT_COMPLEX64",r[r.DT_INT64=9]="DT_INT64",r[r.DT_BOOL=10]="DT_BOOL",r[r.DT_QINT8=11]="DT_QINT8",r[r.DT_QUINT8=12]="DT_QUINT8",r[r.DT_QINT32=13]="DT_QINT32",r[r.DT_BFLOAT16=14]="DT_BFLOAT16",r[r.DT_QINT16=15]="DT_QINT16",r[r.DT_QUINT16=16]="DT_QUINT16",r[r.DT_UINT16=17]="DT_UINT16",r[r.DT_COMPLEX128=18]="DT_COMPLEX128",r[r.DT_HALF=19]="DT_HALF",r[r.DT_RESOURCE=20]="DT_RESOURCE",r[r.DT_VARIANT=21]="DT_VARIANT",r[r.DT_UINT32=22]="DT_UINT32",r[r.DT_UINT64=23]="DT_UINT64",r[r.DT_FLOAT_REF=101]="DT_FLOAT_REF",r[r.DT_DOUBLE_REF=102]="DT_DOUBLE_REF",r[r.DT_INT32_REF=103]="DT_INT32_REF",r[r.DT_UINT8_REF=104]="DT_UINT8_REF",r[r.DT_INT16_REF=105]="DT_INT16_REF",r[r.DT_INT8_REF=106]="DT_INT8_REF",r[r.DT_STRING_REF=107]="DT_STRING_REF",r[r.DT_COMPLEX64_REF=108]="DT_COMPLEX64_REF",r[r.DT_INT64_REF=109]="DT_INT64_REF",r[r.DT_BOOL_REF=110]="DT_BOOL_REF",r[r.DT_QINT8_REF=111]="DT_QINT8_REF",r[r.DT_QUINT8_REF=112]="DT_QUINT8_REF",r[r.DT_QINT32_REF=113]="DT_QINT32_REF",r[r.DT_BFLOAT16_REF=114]="DT_BFLOAT16_REF",r[r.DT_QINT16_REF=115]="DT_QINT16_REF",r[r.DT_QUINT16_REF=116]="DT_QUINT16_REF",r[r.DT_UINT16_REF=117]="DT_UINT16_REF",r[r.DT_COMPLEX128_REF=118]="DT_COMPLEX128_REF",r[r.DT_HALF_REF=119]="DT_HALF_REF",r[r.DT_RESOURCE_REF=120]="DT_RESOURCE_REF",r[r.DT_VARIANT_REF=121]="DT_VARIANT_REF",r[r.DT_UINT32_REF=122]="DT_UINT32_REF",r[r.DT_UINT64_REF=123]="DT_UINT64_REF"})(Me||(Me={}));var CE;(function(r){let t;(function(e){e[e.LEGACY=0]="LEGACY",e[e.V1=1]="V1",e[e.V2=2]="V2"})(t=r.CheckpointFormatVersion||(r.CheckpointFormatVersion={}))})(CE||(CE={}));var AG={};function Jm(r){return AG[r]}function C(r,t,e,o,n){let s=t.inputParams[r];if(s&&s.inputIndexStart!==void 0){let i=s.inputIndexStart,c=s.inputIndexEnd===0?void 0:s.inputIndexEnd===void 0?i+1:s.inputIndexEnd,l=i<0?t.inputNames.length+i:i;if(s.type==="tensor")return re(t.inputNames[l],e,o,n);if(s.type==="tensors"){let m=t.inputs.slice(i,c);return t.inputNames.slice(i,c).filter((d,g)=>{var h;return((h=m[g])===null||h===void 0?void 0:h.op)!=="NoOp"}).map(d=>re(d,e,o,n))}let u=re(t.inputNames[l],e,o,n),p=u.dataSync();return s.type==="number"?p[0]:y.toNestedArray(u.shape,p)}let a=t.attrParams[r];return a&&a.value}function re(r,t,e,o){let[n,s]=Ee(r,e);if(o!=null){let i=o.getHashTableHandleByName(n);if(i!=null)return i}let a=e.currentContextIds.find(i=>!!t[tf(n,i)]);return a!==void 0?t[tf(n,a)][s]:void 0}function ag(r,t,e){return t[tf(r,e.currentContextId)]}function Ir(r,t){let[e,o,n]=Ee(r,t);return[tf(e,t&&t.currentContextId),o,n]}function tf(r,t){return t?`${r}-${t}`:r}function Ee(r,t){if(r==="")return["",0,void 0];let e=t!=null&&t.parseNodeNameCache!=null;if(e){let s=t.parseNodeNameCache.get(r);if(s!=null)return s}let o=r.split(":"),n;if(o.length===1)n=[r,0,void 0];else{let s=o[0],a=o.length===3?o[1]:void 0,i=Number(o[o.length-1]);n=[s,i,a]}return e&&t.parseNodeNameCache.set(r,n),n}function el(r,t,e){let o=C("pad",r,t,e);if(o==="explicit"){o=C("explicitPaddings",r,t,e);let n=[[0,0],[0,0],[0,0],[0,0]];for(let s=0;s<4;s++)n[s][0]=o[s*2],n[s][1]=o[s*2+1];return n}return o}function vr(r){return r.kept?r:He(r)}var ig={};_t(ig,{json:()=>DG});var DG=[{tfOpName:"Add",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"AddV2",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"AddN",category:"arithmetic",inputs:[{start:0,end:0,name:"tensors",type:"tensors"}]},{tfOpName:"BiasAdd",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0},{tfName:"data_format",name:"dataFormat",type:"string",notSupported:!0}]},{tfOpName:"Sub",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"RealDiv",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Div",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"DivNoNan",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"FloorDiv",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Mul",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Maximum",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Minimum",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Pow",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"SquaredDifference",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Mod",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"FloorMod",category:"arithmetic",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]}];var cg={};_t(cg,{json:()=>_G});var _G=[{tfOpName:"Abs",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Acos",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Asin",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Atan",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Atan2",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"y",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Ceil",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"ClipByValue",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"clipValueMin",type:"number"},{start:2,name:"clipValueMax",type:"number"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Complex",category:"basic_math",inputs:[{start:0,name:"real",type:"tensor"},{start:1,name:"imag",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"ComplexAbs",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Cos",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Cosh",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Elu",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Exp",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Floor",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Log",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Imag",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0},{tfName:"Tout",name:"outputType",type:"dtype",notSupported:!0}]},{tfOpName:"Neg",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Real",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0},{tfName:"Tout",name:"outputType",type:"dtype",notSupported:!0}]},{tfOpName:"Prelu",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"alpha",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Relu",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Relu6",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Selu",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Sigmoid",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Sin",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Sinh",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Sqrt",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Rsqrt",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Square",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Tan",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Tanh",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Sign",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Round",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Expm1",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Log1p",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Reciprocal",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Softplus",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Asinh",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Acosh",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Atanh",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Erf",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"LeakyRelu",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"alpha",name:"alpha",type:"number",defaultValue:.2},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"IsNan",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"IsFinite",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"IsInf",category:"basic_math",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]}];var lg={};_t(lg,{json:()=>FG});var FG=[{tfOpName:"EmptyTensorList",category:"control",inputs:[{start:0,name:"elementShape",type:"shape"},{start:1,name:"maxNumElements",type:"number"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"LoopCond",category:"control",inputs:[{start:0,name:"pred",type:"tensor"}]},{tfOpName:"Switch",category:"control",inputs:[{start:0,name:"data",type:"tensor"},{start:1,name:"pred",type:"tensor"}]},{tfOpName:"Merge",category:"control",inputs:[{start:0,end:0,name:"tensors",type:"tensors"}]},{tfOpName:"Enter",category:"control",inputs:[{start:0,name:"tensor",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0},{tfName:"frame_name",name:"frameName",type:"string"},{tfName:"is_constant",name:"isConstant",type:"bool"}]},{tfOpName:"Exit",category:"control",inputs:[{start:0,name:"tensor",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"NextIteration",category:"control",inputs:[{start:0,name:"tensor",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"TensorArrayV3",category:"control",inputs:[{start:0,name:"size",type:"number"}],attrs:[{tfName:"dtype",name:"dtype",type:"dtype"},{tfName:"element_shape",name:"elementShape",type:"shape"},{tfName:"dynamic_size",name:"dynamicSize",type:"bool"},{tfName:"clear_after_read",name:"clearAfterRead",type:"bool"},{tfName:"identical_element_shapes",name:"identicalElementShapes",type:"bool"},{tfName:"tensor_array_name",name:"name",type:"string"}]},{tfOpName:"TensorArrayWriteV3",category:"control",inputs:[{start:0,name:"tensorArrayId",type:"tensor"},{start:1,name:"index",type:"number"},{start:2,name:"tensor",type:"tensor"},{start:3,name:"flowIn",type:"number"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"TensorArrayReadV3",category:"control",inputs:[{start:0,name:"tensorArrayId",type:"tensor"},{start:1,name:"index",type:"number"},{start:2,name:"flowIn",type:"number"}],attrs:[{tfName:"dtype",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"TensorArrayGatherV3",category:"control",inputs:[{start:0,name:"tensorArrayId",type:"tensor"},{start:1,name:"indices",type:"number[]"},{start:2,name:"flowIn",type:"number"}],attrs:[{tfName:"dtype",name:"dtype",type:"dtype"},{tfName:"element_shape",name:"elementShape",type:"shape"}]},{tfOpName:"TensorArrayScatterV3",category:"control",inputs:[{start:0,name:"tensorArrayId",type:"tensor"},{start:1,name:"indices",type:"number[]"},{start:2,name:"tensor",type:"tensor"},{start:3,name:"flowIn",type:"number"}],attrs:[{tfName:"T",name:"dtype",type:"dtype"}]},{tfOpName:"TensorArrayConcatV3",category:"control",inputs:[{start:0,name:"tensorArrayId",type:"tensor"},{start:1,name:"flowIn",type:"number"}],attrs:[{tfName:"dtype",name:"dtype",type:"dtype"},{tfName:"element_shape_except0",name:"elementShapeExcept0",type:"shape",notSupported:!0}]},{tfOpName:"TensorArraySplitV3",category:"control",inputs:[{start:0,name:"tensorArrayId",type:"tensor"},{start:1,name:"tensor",type:"tensor"},{start:2,name:"lengths",type:"number[]"},{start:3,name:"flowIn",type:"number"}],attrs:[{tfName:"T",name:"dtype",type:"dtype"}]},{tfOpName:"TensorArraySizeV3",category:"control",inputs:[{start:0,name:"tensorArrayId",type:"tensor"},{start:1,name:"flowIn",type:"number"}]},{tfOpName:"TensorArrayCloseV3",category:"control",inputs:[{start:0,name:"tensorArrayId",type:"tensor"}]},{tfOpName:"StatelessIf",category:"control",inputs:[{start:0,name:"cond",type:"tensor"},{start:1,end:0,name:"args",type:"tensors"}],attrs:[{tfName:"then_branch",name:"thenBranch",type:"func"},{tfName:"else_branch",name:"elseBranch",type:"func"}]},{tfOpName:"If",category:"control",inputs:[{start:0,name:"cond",type:"tensor"},{start:1,end:0,name:"args",type:"tensors"}],attrs:[{tfName:"then_branch",name:"thenBranch",type:"func"},{tfName:"else_branch",name:"elseBranch",type:"func"}]},{tfOpName:"StatelessWhile",category:"control",inputs:[{start:0,end:0,name:"args",type:"tensors"}],attrs:[{tfName:"cond",name:"cond",type:"func"},{tfName:"body",name:"body",type:"func"}]},{tfOpName:"While",category:"control",inputs:[{start:0,end:0,name:"args",type:"tensors"}],attrs:[{tfName:"cond",name:"cond",type:"func"},{tfName:"body",name:"body",type:"func"}]},{tfOpName:"TensorListScatter",category:"control",inputs:[{start:0,name:"tensor",type:"tensor"},{start:1,name:"indices",type:"number[]"},{start:2,name:"elementShape",type:"shape"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListScatterV2",category:"control",inputs:[{start:0,name:"tensor",type:"tensor"},{start:1,name:"indices",type:"number[]"},{start:2,name:"elementShape",type:"shape"},{start:3,name:"numElements",type:"number"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListGather",category:"control",inputs:[{start:0,name:"tensorListId",type:"tensor"},{start:1,name:"indices",type:"number[]"},{start:2,name:"elementShape",type:"shape"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListGetItem",category:"control",inputs:[{start:0,name:"tensorListId",type:"tensor"},{start:1,name:"index",type:"number"},{start:2,name:"elementShape",type:"shape"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListSetItem",category:"control",inputs:[{start:0,name:"tensorListId",type:"tensor"},{start:1,name:"index",type:"number"},{start:2,name:"tensor",type:"tensor"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListReserve",category:"control",inputs:[{start:0,name:"elementShape",type:"shape"},{start:1,name:"numElements",type:"number"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListFromTensor",category:"control",inputs:[{start:0,name:"tensor",type:"tensor"},{start:1,name:"elementShape",type:"shape"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListStack",category:"control",inputs:[{start:0,name:"tensorListId",type:"tensor"},{start:1,name:"elementShape",type:"shape"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"},{tfName:"num_elements",name:"numElements",type:"dtype"}]},{tfOpName:"TensorListSplit",category:"control",inputs:[{start:0,name:"tensor",type:"tensor"},{start:1,name:"elementShape",type:"shape"},{start:2,name:"lengths",type:"number[]"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListConcat",category:"control",inputs:[{start:0,name:"tensorListId",type:"tensor"}],attrs:[{tfName:"element_shape",name:"elementShape",type:"shape"},{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListConcatV2",category:"control",inputs:[{start:0,name:"tensorListId",type:"tensor"}],attrs:[{tfName:"element_shape",name:"elementShape",type:"shape"},{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListPopBack",category:"control",inputs:[{start:0,name:"tensorListId",type:"tensor"},{start:1,name:"elementShape",type:"shape"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListPushBack",category:"control",inputs:[{start:0,name:"tensorListId",type:"tensor"},{start:1,name:"tensor",type:"tensor"}],attrs:[{tfName:"element_dtype",name:"elementDType",type:"dtype"}]},{tfOpName:"TensorListLength",category:"control",inputs:[{start:0,name:"tensorListId",type:"tensor"}]},{tfOpName:"TensorListResize",category:"control",inputs:[{start:0,name:"tensorListId",type:"tensor"},{start:1,name:"size",type:"number"}]}];var ug={};_t(ug,{json:()=>OG});var OG=[{tfOpName:"AvgPool",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"data_format",name:"dataFormat",type:"string",notSupported:!0},{tfName:"ksize",name:"kernelSize",type:"number[]"},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"MaxPool",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"data_format",name:"dataFormat",type:"string",notSupported:!0},{tfName:"ksize",name:"kernelSize",type:"number[]"},{tfName:"explicit_paddings",name:"explicitPaddings",type:"number[]",defaultValue:[],notSupported:!0},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"MaxPoolWithArgmax",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"ksize",name:"kernelSize",type:"number[]"},{tfName:"include_batch_in_index",name:"includeBatchInIndex",type:"bool"},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"AvgPool3D",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"data_format",name:"dataFormat",type:"string",notSupported:!0},{tfName:"ksize",name:"kernelSize",type:"number[]"},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"MaxPool3D",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"data_format",name:"dataFormat",type:"string",notSupported:!0},{tfName:"ksize",name:"kernelSize",type:"number[]"},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Conv1D",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"filter",type:"tensor"}],attrs:[{tfName:"stride",name:"stride",type:"number"},{tfName:"padding",name:"pad",type:"string"},{tfName:"data_format",name:"dataFormat",type:"string",defaultValue:"NWC"},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0},{tfName:"dilation",name:"dilation",type:"number",defaultValue:1}]},{tfOpName:"Conv2D",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"filter",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0},{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"useCudnnOnGpu",name:"useCudnnOnGpu",type:"bool"},{tfName:"data_format",name:"dataFormat",type:"string",defaultValue:"NHWC"},{tfName:"explicit_paddings",name:"explicitPaddings",type:"number[]",defaultValue:[]},{tfName:"dilations",name:"dilations",type:"number[]"}]},{tfOpName:"_FusedConv2D",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"filter",type:"tensor"},{start:2,end:0,name:"args",type:"tensors"}],attrs:[{tfName:"num_args",name:"numArgs",type:"number"},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0},{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"explicit_paddings",name:"explicitPaddings",type:"number[]",defaultValue:[]},{tfName:"use_cudnn_on_gpu",name:"useCudnnOnGpu",type:"bool",defaultValue:!0},{tfName:"data_format",name:"dataFormat",type:"string",defaultValue:"NHWC"},{tfName:"dilations",name:"dilations",type:"number[]",defaultValue:[1,1,1,1]},{tfName:"fused_ops",name:"fusedOps",type:"string[]",defaultValue:[]},{tfName:"epsilon",name:"epsilon",type:"number",defaultValue:1e-4},{tfName:"leakyrelu_alpha",name:"leakyreluAlpha",type:"number",defaultValue:.2}]},{tfOpName:"Conv2DBackpropInput",category:"convolution",inputs:[{start:2,name:"x",type:"tensor"},{start:1,name:"filter",type:"tensor"},{start:0,name:"outputShape",type:"number[]"}],attrs:[{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"data_format",name:"dataFormat",type:"string",notSupported:!0},{tfName:"explicit_paddings",name:"explicitPaddings",type:"number[]",defaultValue:[]},{tfName:"dilations",name:"dilations",type:"number[]",notSupported:!0}]},{tfOpName:"DepthwiseConv2d",category:"convolution",inputs:[{start:0,name:"input",type:"tensor"},{start:1,name:"filter",type:"tensor"}],attrs:[{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"data_format",name:"dataFormat",type:"string",defaultValue:"NHWC"},{tfName:"explicit_paddings",name:"explicitPaddings",type:"number[]",defaultValue:[]},{tfName:"dilations",name:"dilations",type:"number[]"}]},{tfOpName:"DepthwiseConv2dNative",category:"convolution",inputs:[{start:0,name:"input",type:"tensor"},{start:1,name:"filter",type:"tensor"}],attrs:[{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"data_format",name:"dataFormat",type:"string",defaultValue:"NHWC"},{tfName:"explicit_paddings",name:"explicitPaddings",type:"number[]",defaultValue:[]},{tfName:"dilations",name:"dilations",type:"number[]"}]},{tfOpName:"FusedDepthwiseConv2dNative",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"filter",type:"tensor"},{start:2,end:0,name:"args",type:"tensors"}],attrs:[{tfName:"num_args",name:"numArgs",type:"number"},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0},{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"data_format",name:"dataFormat",type:"string",defaultValue:"NHWC"},{tfName:"dilations",name:"dilations",type:"number[]",defaultValue:[1,1,1,1]},{tfName:"fused_ops",name:"fusedOps",type:"string[]",defaultValue:[]},{tfName:"explicit_paddings",name:"explicitPaddings",type:"number[]",defaultValue:[]}]},{tfOpName:"Conv3D",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"filter",type:"tensor"}],attrs:[{tfName:"strides",name:"strides",type:"number[]"},{tfName:"padding",name:"pad",type:"string"},{tfName:"data_format",name:"dataFormat",type:"string",defaultValue:"NHWC"},{tfName:"dilations",name:"dilations",type:"number[]"}]},{tfOpName:"Dilation2D",category:"convolution",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"filter",type:"tensor"}],attrs:[{tfName:"strides",name:"strides",type:"number[]"},{tfName:"rates",name:"dilations",type:"number[]"},{tfName:"padding",name:"pad",type:"string"}]}];var pg={};_t(pg,{json:()=>PG});var PG=[{tfOpName:"Fill",category:"creation",inputs:[{start:0,name:"shape",type:"number[]"},{start:1,name:"value",type:"number"}],attrs:[{tfName:"T",name:"dtype",type:"dtype"}]},{tfOpName:"LinSpace",category:"creation",inputs:[{start:0,name:"start",type:"number"},{start:1,name:"stop",type:"number"},{start:2,name:"num",type:"number"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"OneHot",category:"creation",inputs:[{start:0,name:"indices",type:"tensor"},{start:1,name:"depth",type:"number"},{start:2,name:"onValue",type:"number",defaultValue:1},{start:3,name:"offValue",type:"number",defaultValue:0}],attrs:[{tfName:"axis",name:"axis",type:"number",notSupported:!0},{tfName:"T",name:"dtype",type:"dtype"}]},{tfOpName:"Ones",category:"creation",inputs:[{start:0,name:"shape",type:"number[]"}],attrs:[{tfName:"T",name:"dtype",type:"dtype"}]},{tfOpName:"OnesLike",category:"creation",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"dtype",name:"dtype",type:"dtype"}]},{tfOpName:"RandomStandardNormal",category:"creation",inputs:[{start:0,name:"shape",type:"number[]"}],attrs:[{tfName:"seed",name:"seed",type:"number",defaultValue:0},{tfName:"seed2",name:"seed2",type:"number",defaultValue:0,notSupported:!0},{tfName:"dtype",name:"dtype",type:"dtype"},{tfName:"T",name:"T",type:"number",notSupported:!0}]},{tfOpName:"RandomUniform",category:"creation",inputs:[{start:0,name:"shape",type:"number[]"}],attrs:[{tfName:"minval",name:"minval",type:"number",defaultValue:0},{tfName:"maxval",name:"maxval",type:"number",defaultValue:1},{tfName:"dtype",name:"dtype",type:"dtype"},{tfName:"seed",name:"seed",type:"number",defaultValue:0},{tfName:"seed2",name:"seed2",type:"number",defaultValue:0,notSupported:!0},{tfName:"T",name:"T",type:"number",notSupported:!0}]},{tfOpName:"RandomUniformInt",category:"creation",inputs:[{start:0,name:"shape",type:"number[]"}],attrs:[{tfName:"minval",name:"minval",type:"number"},{tfName:"maxval",name:"maxval",type:"number"},{tfName:"seed",name:"seed",type:"number",defaultValue:0},{tfName:"seed2",name:"seed2",type:"number",defaultValue:0,notSupported:!0}]},{tfOpName:"Range",category:"creation",inputs:[{start:0,name:"start",type:"number"},{start:1,name:"stop",type:"number"},{start:2,name:"step",type:"number",defaultValue:0}],attrs:[{tfName:"Tidx",name:"dtype",type:"dtype"}]},{tfOpName:"TruncatedNormal",category:"creation",inputs:[{start:0,name:"shape",type:"number[]"}],attrs:[{tfName:"means",name:"mean",type:"number",defaultValue:0},{tfName:"stddev",name:"stdDev",type:"number",defaultValue:1},{tfName:"seed",name:"seed",type:"number"},{tfName:"seed2",name:"seed2",type:"number",defaultValue:0,notSupported:!0},{tfName:"dtype",name:"dtype",type:"dtype"},{tfName:"T",name:"T",type:"number",notSupported:!0}]},{tfOpName:"Zeros",category:"creation",inputs:[{start:0,name:"shape",type:"number[]"}],attrs:[{tfName:"T",name:"dtype",type:"dtype"}]},{tfOpName:"ZerosLike",category:"creation",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype"}]},{tfOpName:"Multinomial",category:"creation",inputs:[{start:0,name:"logits",type:"tensor"},{start:1,name:"numSamples",type:"number"}],attrs:[{tfName:"seed",name:"seed",type:"number"},{tfName:"seed2",name:"seed2",type:"number"},{tfName:"T",name:"dtype",type:"dtype"},{tfName:"output_dtype",name:"output_dtype",type:"dtype"}]}];var mg={};_t(mg,{json:()=>LG});var LG=[{tfOpName:"NonMaxSuppressionV2",category:"dynamic",inputs:[{start:0,name:"boxes",type:"tensor"},{start:1,name:"scores",type:"tensor"},{start:2,name:"maxOutputSize",type:"number"},{start:3,name:"iouThreshold",type:"number"}]},{tfOpName:"NonMaxSuppressionV3",category:"dynamic",inputs:[{start:0,name:"boxes",type:"tensor"},{start:1,name:"scores",type:"tensor"},{start:2,name:"maxOutputSize",type:"number"},{start:3,name:"iouThreshold",type:"number"},{start:4,name:"scoreThreshold",type:"number"}]},{tfOpName:"NonMaxSuppressionV4",category:"dynamic",inputs:[{start:0,name:"boxes",type:"tensor"},{start:1,name:"scores",type:"tensor"},{start:2,name:"maxOutputSize",type:"number"},{start:3,name:"iouThreshold",type:"number"},{start:4,name:"scoreThreshold",type:"number"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0},{tfName:"T_threshold",name:"threshold",type:"dtype",notSupported:!0},{tfName:"pad_to_max_output_size",name:"padToMaxOutputSize",type:"bool"}]},{tfOpName:"NonMaxSuppressionV5",category:"dynamic",inputs:[{start:0,name:"boxes",type:"tensor"},{start:1,name:"scores",type:"tensor"},{start:2,name:"maxOutputSize",type:"number"},{start:3,name:"iouThreshold",type:"number"},{start:4,name:"scoreThreshold",type:"number"},{start:5,name:"softNmsSigma",type:"number"}]},{tfOpName:"Where",category:"dynamic",inputs:[{start:0,name:"condition",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"ListDiff",category:"dynamic",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"y",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]}];var fg={};_t(fg,{json:()=>BG});var BG=[{tfOpName:"LowerBound",category:"evaluation",inputs:[{start:0,name:"sortedSequence",type:"tensor"},{start:1,name:"values",type:"tensor"}]},{tfOpName:"TopKV2",category:"evaluation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"k",type:"number"}],attrs:[{tfName:"sorted",name:"sorted",type:"bool"}]},{tfOpName:"UpperBound",category:"evaluation",inputs:[{start:0,name:"sortedSequence",type:"tensor"},{start:1,name:"values",type:"tensor"}]},{tfOpName:"Unique",category:"evaluation",inputs:[{start:0,name:"x",type:"tensor"}]},{tfOpName:"UniqueV2",category:"evaluation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number"}]}];var dg={};_t(dg,{json:()=>VG});var VG=[{tfOpName:"PlaceholderWithDefault",category:"graph",inputs:[{start:0,name:"default",type:"tensor"}],attrs:[{tfName:"shape",name:"shape",type:"shape"},{tfName:"dtype",name:"dtype",type:"dtype"}]},{tfOpName:"Placeholder",category:"graph",attrs:[{tfName:"shape",name:"shape",type:"shape"},{tfName:"dtype",name:"dtype",type:"dtype"}]},{tfOpName:"Const",category:"graph"},{tfOpName:"Identity",category:"graph",inputs:[{start:0,name:"x",type:"tensor"}]},{tfOpName:"IdentityN",category:"graph",inputs:[{start:0,end:0,name:"x",type:"tensors"}]},{tfOpName:"Snapshot",category:"graph",inputs:[{start:0,name:"x",type:"tensor"}]},{tfOpName:"Rank",category:"graph",inputs:[{start:0,name:"x",type:"tensor"}]},{tfOpName:"Size",category:"graph",inputs:[{start:0,name:"x",type:"tensor"}]},{tfOpName:"Shape",category:"graph",inputs:[{start:0,name:"x",type:"tensor"}]},{tfOpName:"ShapeN",category:"graph",inputs:[{start:0,end:0,name:"x",type:"tensors"}]},{tfOpName:"Print",category:"graph",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"data",type:"tensors"}],attrs:[{tfName:"message",name:"message",type:"string"},{tfName:"first_n",name:"firstN",type:"number",notSupported:!0},{tfName:"summarize",name:"summarize",type:"number",defaultValue:3}]},{tfOpName:"NoOp",category:"graph",inputs:[]},{tfOpName:"StopGradient",category:"graph",inputs:[{start:0,name:"x",type:"tensor"}]},{tfOpName:"FakeQuantWithMinMaxVars",category:"graph",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"min",name:"min",type:"number"},{tfName:"max",name:"max",type:"number"}]}];var hg={};_t(hg,{json:()=>MG});var MG=[{tfOpName:"HashTable",category:"hash_table",inputs:[],attrs:[{tfName:"shared_name",name:"sharedName",type:"string"},{tfName:"use_node_name_sharing",name:"useNodeNameSharing",type:"bool"},{tfName:"key_dtype",name:"keyDType",type:"dtype"},{tfName:"value_dtype",name:"valueDType",type:"dtype"}]},{tfOpName:"HashTableV2",category:"hash_table",inputs:[],attrs:[{tfName:"shared_name",name:"sharedName",type:"string"},{tfName:"use_node_name_sharing",name:"useNodeNameSharing",type:"bool"},{tfName:"key_dtype",name:"keyDType",type:"dtype"},{tfName:"value_dtype",name:"valueDType",type:"dtype"}]},{tfOpName:"LookupTableImport",category:"hash_table",inputs:[{start:0,name:"tableHandle",type:"tensor"},{start:1,name:"keys",type:"tensor"},{start:2,name:"values",type:"tensor"}],attrs:[{tfName:"Tin",name:"tIn",type:"dtype",notSupported:!0},{tfName:"Tout",name:"tOut",type:"dtype",notSupported:!0}]},{tfOpName:"LookupTableImportV2",category:"hash_table",inputs:[{start:0,name:"tableHandle",type:"tensor"},{start:1,name:"keys",type:"tensor"},{start:2,name:"values",type:"tensor"}],attrs:[{tfName:"Tin",name:"tIn",type:"dtype",notSupported:!0},{tfName:"Tout",name:"tOut",type:"dtype",notSupported:!0}]},{tfOpName:"LookupTableFind",category:"hash_table",inputs:[{start:0,name:"tableHandle",type:"tensor"},{start:1,name:"keys",type:"tensor"},{start:2,name:"defaultValue",type:"tensor"}],attrs:[{tfName:"Tin",name:"tIn",type:"dtype",notSupported:!0},{tfName:"Tout",name:"tOut",type:"dtype",notSupported:!0}]},{tfOpName:"LookupTableFindV2",category:"hash_table",inputs:[{start:0,name:"tableHandle",type:"tensor"},{start:1,name:"keys",type:"tensor"},{start:2,name:"defaultValue",type:"tensor"}],attrs:[{tfName:"Tin",name:"tIn",type:"dtype",notSupported:!0},{tfName:"Tout",name:"tOut",type:"dtype",notSupported:!0}]},{tfOpName:"LookupTableSize",category:"hash_table",inputs:[{start:0,name:"tableHandle",type:"tensor"}]},{tfOpName:"LookupTableSizeV2",category:"hash_table",inputs:[{start:0,name:"tableHandle",type:"tensor"}]},{tfOpName:"InitializeTable",category:"hash_table",inputs:[{start:0,name:"tableHandle",type:"tensor"},{start:1,name:"keys",type:"tensor"},{start:2,name:"values",type:"tensor"}]},{tfOpName:"InitializeTableV2",category:"hash_table",inputs:[{start:0,name:"tableHandle",type:"tensor"},{start:1,name:"keys",type:"tensor"},{start:2,name:"values",type:"tensor"}]}];var gg={};_t(gg,{json:()=>zG});var zG=[{tfOpName:"ResizeBilinear",category:"image",inputs:[{start:0,name:"images",type:"tensor"},{start:1,name:"size",type:"number[]"}],attrs:[{tfName:"align_corners",name:"alignCorners",type:"bool"},{tfName:"half_pixel_centers",name:"halfPixelCenters",type:"bool"},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"ResizeNearestNeighbor",category:"image",inputs:[{start:0,name:"images",type:"tensor"},{start:1,name:"size",type:"number[]"}],attrs:[{tfName:"align_corners",name:"alignCorners",type:"bool"},{tfName:"half_pixel_centers",name:"halfPixelCenters",type:"bool"},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"CropAndResize",category:"image",inputs:[{start:0,name:"image",type:"tensor"},{start:1,name:"boxes",type:"tensor"},{start:2,name:"boxInd",type:"tensor"},{start:3,name:"cropSize",type:"number[]"}],attrs:[{tfName:"method",name:"method",type:"string"},{tfName:"extrapolation_value",name:"extrapolationValue",type:"number"}]},{tfOpName:"ImageProjectiveTransformV3",category:"image",inputs:[{start:0,name:"images",type:"tensor"},{start:1,name:"transforms",type:"tensor"},{start:2,name:"outputShape",type:"number[]"},{start:3,name:"fillValue",type:"number"}],attrs:[{tfName:"interpolation",name:"interpolation",type:"string"},{tfName:"fill_mode",name:"fillMode",type:"string"}]}];var xg={};_t(xg,{json:()=>WG});var WG=[{tfOpName:"Equal",category:"logical",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"NotEqual",category:"logical",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Greater",category:"logical",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"GreaterEqual",category:"logical",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Less",category:"logical",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"LessEqual",category:"logical",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"LogicalAnd",category:"logical",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"LogicalNot",category:"logical",inputs:[{start:0,name:"a",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"LogicalOr",category:"logical",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Select",category:"logical",inputs:[{start:0,name:"condition",type:"tensor"},{start:1,name:"a",type:"tensor"},{start:2,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"SelectV2",category:"logical",inputs:[{start:0,name:"condition",type:"tensor"},{start:1,name:"a",type:"tensor"},{start:2,name:"b",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"BitwiseAnd",category:"logical",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"y",type:"tensor"}]}];var yg={};_t(yg,{json:()=>GG});var GG=[{tfOpName:"_FusedMatMul",category:"matrices",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"},{start:2,end:0,name:"args",type:"tensors"}],attrs:[{tfName:"num_args",name:"numArgs",type:"number"},{tfName:"fused_ops",name:"fusedOps",type:"string[]",defaultValue:[]},{tfName:"epsilon",name:"epsilon",type:"number",defaultValue:1e-4},{tfName:"transpose_a",name:"transposeA",type:"bool",defaultValue:!1},{tfName:"transpose_b",name:"transposeB",type:"bool",defaultValue:!1},{tfName:"leakyrelu_alpha",name:"leakyreluAlpha",type:"number",defaultValue:.2},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"MatMul",category:"matrices",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"transpose_a",name:"transposeA",type:"bool",defaultValue:!1},{tfName:"transpose_b",name:"transposeB",type:"bool",defaultValue:!1},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"BatchMatMul",category:"matrices",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"adj_x",name:"transposeA",type:"bool",defaultValue:!1},{tfName:"adj_y",name:"transposeB",type:"bool",defaultValue:!1},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"BatchMatMulV2",category:"matrices",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"b",type:"tensor"}],attrs:[{tfName:"adj_x",name:"transposeA",type:"bool",defaultValue:!1},{tfName:"adj_y",name:"transposeB",type:"bool",defaultValue:!1},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Transpose",category:"matrices",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"perm",type:"number[]"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Einsum",category:"matrices",inputs:[{start:0,end:0,name:"tensors",type:"tensors"}],attrs:[{tfName:"equation",name:"equation",type:"string"},{tfName:"N",name:"n",type:"number",defaultValue:2},{tfName:"T",name:"dtype",type:"dtype"}]},{tfOpName:"MatrixBandPart",category:"matrices",inputs:[{start:0,name:"a",type:"tensor"},{start:1,name:"numLower",type:"tensor"},{start:1,name:"numUpper",type:"tensor"}]}];var bg={};_t(bg,{json:()=>UG});var UG=[{tfOpName:"EuclideanNorm",category:"normalization",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number[]"}],attrs:[{tfName:"keep_dims",name:"keepDims",type:"bool",defaultValue:!1}]},{tfOpName:"FusedBatchNorm",category:"normalization",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"scale",type:"tensor"},{start:2,name:"offset",type:"tensor"},{start:3,name:"mean",type:"tensor"},{start:4,name:"variance",type:"tensor"}],attrs:[{tfName:"epsilon",name:"epsilon",type:"number",defaultValue:.001},{tfName:"data_format",name:"dataFormat",type:"string",notSupported:!0}]},{tfOpName:"FusedBatchNormV2",category:"normalization",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"scale",type:"tensor"},{start:2,name:"offset",type:"tensor"},{start:3,name:"mean",type:"tensor"},{start:4,name:"variance",type:"tensor"}],attrs:[{tfName:"epsilon",name:"epsilon",type:"number",defaultValue:.001},{tfName:"data_format",name:"dataFormat",type:"string",notSupported:!0}]},{tfOpName:"FusedBatchNormV3",category:"normalization",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"scale",type:"tensor"},{start:2,name:"offset",type:"tensor"},{start:3,name:"mean",type:"tensor"},{start:4,name:"variance",type:"tensor"}],attrs:[{tfName:"epsilon",name:"epsilon",type:"number",defaultValue:.001},{tfName:"data_format",name:"dataFormat",type:"string",notSupported:!0}]},{tfOpName:"LRN",category:"normalization",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"depth_radius",name:"radius",type:"number",defaultValue:5},{tfName:"bias",name:"bias",type:"number",defaultValue:1},{tfName:"alpha",name:"alpha",type:"number",defaultValue:1},{tfName:"beta",name:"beta",type:"number",defaultValue:.5}]},{tfOpName:"Softmax",category:"normalization",inputs:[{start:0,name:"x",type:"tensor"}]},{tfOpName:"LogSoftmax",category:"normalization",inputs:[{start:0,name:"x",type:"tensor"}]}];var Cg={};_t(Cg,{json:()=>HG});var HG=[{tfOpName:"Bincount",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"size",type:"number"},{start:2,name:"weights",type:"tensor"}]},{tfOpName:"DenseBincount",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"size",type:"number"},{start:2,name:"weights",type:"tensor"}],attrs:[{tfName:"binary_output",name:"binaryOutput",type:"bool"}]},{tfOpName:"Max",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number[]"}],attrs:[{tfName:"keep_dims",name:"keepDims",type:"bool"}]},{tfOpName:"Mean",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number[]"}],attrs:[{tfName:"keep_dims",name:"keepDims",type:"bool"}]},{tfOpName:"Min",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number[]"}],attrs:[{tfName:"keep_dims",name:"keepDims",type:"bool"}]},{tfOpName:"Sum",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number[]"}],attrs:[{tfName:"keep_dims",name:"keepDims",type:"bool"}]},{tfOpName:"All",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number[]"}],attrs:[{tfName:"keep_dims",name:"keepDims",type:"bool"}]},{tfOpName:"Any",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number[]"}],attrs:[{tfName:"keep_dims",name:"keepDims",type:"bool"}]},{tfOpName:"ArgMax",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number"}]},{tfOpName:"ArgMin",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number"}]},{tfOpName:"Prod",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number[]"}],attrs:[{tfName:"keep_dims",name:"keepDims",type:"bool"},{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"Cumprod",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number"}],attrs:[{tfName:"exclusive",name:"exclusive",type:"bool"},{tfName:"reverse",name:"reverse",type:"bool"}]},{tfOpName:"Cumsum",category:"reduction",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number"}],attrs:[{tfName:"exclusive",name:"exclusive",type:"bool"},{tfName:"reverse",name:"reverse",type:"bool"}]}];var Sg={};_t(Sg,{json:()=>KG});var KG=[{tfOpName:"ConcatV2",category:"slice_join",inputs:[{start:0,end:-1,name:"tensors",type:"tensors"},{start:-1,name:"axis",type:"number"}],attrs:[{tfName:"N",name:"n",type:"number",defaultValue:2}]},{tfOpName:"Concat",category:"slice_join",inputs:[{start:1,end:0,name:"tensors",type:"tensors"},{start:0,name:"axis",type:"number"}],attrs:[{tfName:"N",name:"n",type:"number",defaultValue:2}]},{tfOpName:"GatherV2",category:"slice_join",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"indices",type:"tensor"},{start:2,name:"axis",type:"number",defaultValue:0}],attrs:[{tfName:"batch_dims",name:"batchDims",type:"number",defaultValue:0}]},{tfOpName:"Gather",category:"slice_join",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"indices",type:"tensor"}],attrs:[{tfName:"validate_indices",name:"validateIndices",type:"bool",notSupported:!0}]},{tfOpName:"Reverse",category:"slice_join",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"dims",type:"bool[]"}]},{tfOpName:"ReverseV2",category:"slice_join",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number[]"}]},{tfOpName:"Slice",category:"slice_join",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"begin",type:"number[]"},{start:2,name:"size",type:"number[]"}]},{tfOpName:"StridedSlice",category:"slice_join",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"begin",type:"number[]"},{start:2,name:"end",type:"number[]"},{start:3,name:"strides",type:"number[]"}],attrs:[{tfName:"begin_mask",name:"beginMask",type:"number",defaultValue:0},{tfName:"end_mask",name:"endMask",type:"number",defaultValue:0},{tfName:"new_axis_mask",name:"newAxisMask",type:"number",defaultValue:0},{tfName:"ellipsis_mask",name:"ellipsisMask",type:"number",defaultValue:0},{tfName:"shrink_axis_mask",name:"shrinkAxisMask",type:"number",defaultValue:0}]},{tfOpName:"Pack",category:"slice_join",inputs:[{start:0,end:0,name:"tensors",type:"tensors"}],attrs:[{tfName:"axis",name:"axis",type:"number",defaultValue:0}]},{tfOpName:"Unpack",category:"slice_join",inputs:[{start:0,name:"tensor",type:"tensor"}],attrs:[{tfName:"axis",name:"axis",type:"number",defaultValue:0},{tfName:"num",name:"num",type:"number",defaultValue:0,notSupported:!0}]},{tfOpName:"Tile",category:"slice_join",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"reps",type:"number[]"}]},{tfOpName:"Split",category:"slice_join",inputs:[{start:0,name:"axis",type:"number",defaultValue:0},{start:1,name:"x",type:"tensor"}],attrs:[{tfName:"num_split",name:"numOrSizeSplits",type:"number",defaultValue:1}]},{tfOpName:"SplitV",category:"slice_join",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"numOrSizeSplits",type:"number[]"},{start:2,name:"axis",type:"number",defaultValue:0}]},{tfOpName:"ScatterNd",category:"slice_join",inputs:[{start:0,name:"indices",type:"tensor"},{start:1,name:"values",type:"tensor"},{start:2,name:"shape",type:"number[]"}]},{tfOpName:"GatherNd",category:"slice_join",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"indices",type:"tensor"}]},{tfOpName:"SparseToDense",category:"slice_join",inputs:[{start:0,name:"sparseIndices",type:"tensor"},{start:1,name:"outputShape",type:"number[]"},{start:2,name:"sparseValues",type:"tensor"},{start:3,name:"defaultValue",type:"tensor"}],attrs:[{tfName:"validate_indices",name:"validateIndices",type:"bool",defaultValue:!1,notSupported:!0}]},{tfOpName:"TensorScatterUpdate",category:"slice_join",inputs:[{start:0,name:"tensor",type:"tensor"},{start:1,name:"indices",type:"tensor"},{start:2,name:"values",type:"tensor"}]}];var wg={};_t(wg,{json:()=>qG});var qG=[{tfOpName:"SparseFillEmptyRows",category:"sparse",inputs:[{start:0,name:"indices",type:"tensor"},{start:1,name:"values",type:"tensor"},{start:2,name:"denseShape",type:"tensor"},{start:3,name:"defaultValue",type:"tensor"}]},{tfOpName:"SparseReshape",category:"sparse",inputs:[{start:0,name:"inputIndices",type:"tensor"},{start:1,name:"inputShape",type:"tensor"},{start:2,name:"newShape",type:"tensor"}],attrs:[{tfName:"T",name:"dtype",type:"dtype",notSupported:!0}]},{tfOpName:"SparseSegmentMean",category:"sparse",inputs:[{start:0,name:"data",type:"tensor"},{start:1,name:"indices",type:"tensor"},{start:2,name:"segmentIds",type:"tensor"}]},{tfOpName:"SparseSegmentSum",category:"sparse",inputs:[{start:0,name:"data",type:"tensor"},{start:1,name:"indices",type:"tensor"},{start:2,name:"segmentIds",type:"tensor"}]}];var Ng={};_t(Ng,{json:()=>jG});var jG=[{tfOpName:"FFT",category:"spectral",inputs:[{start:0,name:"x",type:"tensor"}]},{tfOpName:"IFFT",category:"spectral",inputs:[{start:0,name:"x",type:"tensor"}]},{tfOpName:"RFFT",category:"spectral",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"fft_length",type:"number",notSupported:!0}]},{tfOpName:"IRFFT",category:"spectral",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"fft_length",type:"number",notSupported:!0}]}];var Tg={};_t(Tg,{json:()=>XG});var XG=[{tfOpName:"StaticRegexReplace",category:"string",inputs:[{start:0,name:"input",type:"tensor"}],attrs:[{tfName:"pattern",name:"pattern",type:"string"},{tfName:"rewrite",name:"rewrite",type:"string"},{tfName:"replace_global",name:"replaceGlobal",type:"bool"}]},{tfOpName:"StringNGrams",category:"string",inputs:[{start:0,name:"data",type:"tensor"},{start:1,name:"dataSplits",type:"tensor"}],attrs:[{tfName:"separator",name:"separator",type:"string"},{tfName:"ngram_widths",name:"nGramWidths",type:"number[]"},{tfName:"left_pad",name:"leftPad",type:"string"},{tfName:"right_pad",name:"rightPad",type:"string"},{tfName:"pad_width",name:"padWidth",type:"number"},{tfName:"preserve_short_sequences",name:"preserveShortSequences",type:"bool"}],outputs:["ngrams","ngrams_splits"]},{tfOpName:"StringSplit",category:"string",inputs:[{start:0,name:"input",type:"tensor"},{start:1,name:"delimiter",type:"tensor"}],attrs:[{tfName:"skip_empty",name:"skipEmpty",type:"bool"}],outputs:["indices","values","shape"]},{tfOpName:"StringToHashBucketFast",category:"string",inputs:[{start:0,name:"input",type:"tensor"}],attrs:[{tfName:"num_buckets",name:"numBuckets",type:"number"}]}];var Ig={};_t(Ig,{json:()=>YG});var YG=[{tfOpName:"Cast",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"SrcT",name:"sdtype",type:"dtype",notSupported:!0},{tfName:"DstT",name:"dtype",type:"dtype"}]},{tfOpName:"ExpandDims",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"axis",type:"number"}]},{tfOpName:"MirrorPad",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"padding",type:"number[]"}],attrs:[{tfName:"mode",name:"mode",type:"string"}]},{tfOpName:"Pad",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"padding",type:"number[]"}],attrs:[{tfName:"constant_value",name:"constantValue",type:"number",defaultValue:0}]},{tfOpName:"PadV2",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"padding",type:"number[]"},{start:2,name:"constantValue",type:"number",defaultValue:0}]},{tfOpName:"Reshape",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"shape",type:"number[]"}]},{tfOpName:"EnsureShape",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"shape",type:"number[]"}]},{tfOpName:"Squeeze",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"axis",tfDeprecatedName:"squeeze_dims",name:"axis",type:"number[]"}]},{tfOpName:"SpaceToBatchND",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"blockShape",type:"number[]"},{start:2,name:"paddings",type:"number[]"}]},{tfOpName:"BatchToSpaceND",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"blockShape",type:"number[]"},{start:2,name:"crops",type:"number[]"}]},{tfOpName:"DepthToSpace",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"}],attrs:[{tfName:"block_size",name:"blockSize",type:"number"},{tfName:"data_format",name:"dataFormat",type:"string"}]},{tfOpName:"BroadcastTo",category:"transformation",inputs:[{start:0,name:"x",type:"tensor"},{start:1,name:"shape",type:"number[]"}],attrs:[]},{tfOpName:"BroadcastArgs",category:"transformation",inputs:[{start:0,name:"s0",type:"tensor"},{start:1,name:"s1",type:"tensor"}],attrs:[]}];var rl=class{static get Instance(){return this._instance||(this._instance=new this)}constructor(){let t=[ig,cg,lg,ug,pg,mg,fg,dg,hg,gg,xg,yg,bg,Cg,Sg,wg,Ng,Tg,Ig],e=[].concat(...t.map(o=>o.json));this.opMappers=e.reduce((o,n)=>(o[n.tfOpName]=n,o),{})}transformGraph(t,e={}){let o=t.node,n=[],s=[],a=[],i=o.reduce((g,h)=>(g[h.name]=this.mapNode(h),h.op.startsWith("Placeholder")?n.push(g[h.name]):h.op==="Const"?s.push(g[h.name]):(h.input==null||h.input.length===0)&&a.push(g[h.name]),g),{}),c=[],l=[],u={},p={};e!=null&&(u=this.mapSignatureEntries(e.inputs),p=this.mapSignatureEntries(e.outputs));let m=Object.keys(i);m.forEach(g=>{let h=i[g];h.inputNames.forEach((x,b)=>{let[N,,w]=Ir(x),E=i[N];if(E.outputs!=null){let $=E.outputs.indexOf(w);if($!==-1){let R=`${N}:${$}`;h.inputNames[b]=R}}h.inputs.push(E),E.children.push(h)})}),Object.keys(p).length===0?m.forEach(g=>{let h=i[g];h.children.length===0&&l.push(h)}):Object.keys(p).forEach(g=>{let[h]=Ir(g),x=i[h];x!=null&&(x.signatureKey=p[g],l.push(x))}),Object.keys(u).length>0?Object.keys(u).forEach(g=>{let[h]=Ir(g),x=i[h];x&&(x.signatureKey=u[g],c.push(x))}):c=n;let f={};t.library!=null&&t.library.function!=null&&(f=t.library.function.reduce((g,h)=>(g[h.signature.name]=this.mapFunction(h),g),{}));let d={nodes:i,inputs:c,outputs:l,weights:s,placeholders:n,signature:e,functions:f};return a.length>0&&(d.initNodes=a),d}mapSignatureEntries(t){return Object.keys(t||{}).reduce((e,o)=>(e[t[o].name]=o,e),{})}mapNode(t){let e=Jm(t.op)||this.opMappers[t.op]||{};t.attr==null&&(t.attr={});let o={name:t.name,op:t.op,category:e.category,inputNames:(t.input||[]).map(n=>n.startsWith("^")?n.slice(1):n),inputs:[],children:[],inputParams:{},attrParams:{},rawAttrs:t.attr,outputs:e.outputs};return e.inputs!=null&&(o.inputParams=e.inputs.reduce((n,s)=>(n[s.name]={type:s.type,inputIndexStart:s.start,inputIndexEnd:s.end},n),{})),e.attrs!=null&&(o.attrParams=e.attrs.reduce((n,s)=>{let a=s.type,i;switch(s.type){case"string":i=ef(t.attr,s.tfName,s.defaultValue),i===void 0&&s.tfDeprecatedName&&(i=ef(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"string[]":i=lf(t.attr,s.tfName,s.defaultValue),i===void 0&&s.tfDeprecatedName&&(i=lf(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"number":i=of(t.attr,s.tfName,s.defaultValue||0),i===void 0&&s.tfDeprecatedName&&(i=of(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"number[]":i=cf(t.attr,s.tfName,s.defaultValue),i===void 0&&s.tfDeprecatedName&&(i=cf(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"bool":i=rf(t.attr,s.tfName,s.defaultValue),i===void 0&&s.tfDeprecatedName&&(i=rf(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"bool[]":i=pf(t.attr,s.tfName,s.defaultValue),i===void 0&&s.tfDeprecatedName&&(i=pf(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"shape":i=af(t.attr,s.tfName,s.defaultValue),i===void 0&&s.tfDeprecatedName&&(i=af(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"shape[]":i=uf(t.attr,s.tfName,s.defaultValue),i===void 0&&s.tfDeprecatedName&&(i=uf(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"dtype":i=nf(t.attr,s.tfName,s.defaultValue),i===void 0&&s.tfDeprecatedName&&(i=nf(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"dtype[]":i=sf(t.attr,s.tfName,s.defaultValue),i===void 0&&s.tfDeprecatedName&&(i=sf(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"func":i=SE(t.attr,s.tfName,s.defaultValue),i===void 0&&s.tfDeprecatedName&&(i=SE(t.attr,s.tfDeprecatedName,s.defaultValue));break;case"tensor":case"tensors":break;default:throw new Error(`Unsupported param type: ${s.type} for op: ${t.op}`)}return n[s.name]={value:i,type:a},n},{})),o}mapFunction(t){let e=t.nodeDef,o=[],n=[],s={};e!=null&&(s=e.reduce((p,m)=>(p[m.name]=this.mapNode(m),m.op==="Const"&&n.push(p[m.name]),p),{}));let a=[],i=[];t.signature.inputArg.forEach(p=>{let[m]=Ir(p.name),f={name:m,op:"Placeholder",inputs:[],inputNames:[],category:"graph",inputParams:{},attrParams:{dtype:{value:vg(p.type),type:"dtype"}},children:[]};f.signatureKey=p.name,a.push(f),s[m]=f}),Object.keys(s).forEach(p=>{let m=s[p];m.inputNames.forEach((f,d)=>{let[g,,h]=Ir(f),x=s[g];if(x.outputs!=null){let b=x.outputs.indexOf(h);if(b!==-1){let N=`${g}:${b}`;m.inputNames[d]=N}}m.inputs.push(x),x.children.push(m)})});let l=t.ret;t.signature.outputArg.forEach(p=>{let[m,f]=Ir(l[p.name]),d=s[m];d!=null&&(d.defaultOutput=f,i.push(d))});let u=this.mapArgsToSignature(t);return{nodes:s,inputs:a,outputs:i,weights:n,placeholders:o,signature:u}}mapArgsToSignature(t){return{methodName:t.signature.name,inputs:t.signature.inputArg.reduce((e,o)=>(e[o.name]=this.mapArgToTensorInfo(o),e),{}),outputs:t.signature.outputArg.reduce((e,o)=>(e[o.name]=this.mapArgToTensorInfo(o,t.ret),e),{})}}mapArgToTensorInfo(t,e){let o=t.name;return e!=null&&(o=e[o]),{name:o,dtype:t.type}}};function ZG(r){let t=D().global;if(typeof t.atob<"u")return t.atob(r);if(typeof Buffer<"u")return new Buffer(r,"base64").toString();throw new Error("Unable to decode base64 in this environment. Missing built-in atob() or Buffer()")}function wE(r,t){let e=Array.isArray(r)?String.fromCharCode.apply(null,r):ZG(r);return t?e:e.toLowerCase()}function ef(r,t,e,o=!1){let n=r[t];return n!=null?wE(n.s,o):e}function rf(r,t,e){let o=r[t];return o?o.b:e}function of(r,t,e){let o=r[t]||{},n=o.i!=null?o.i:o.f!=null?o.f:e;return typeof n=="number"?n:parseInt(n,10)}function vg(r){switch(typeof r=="string"&&(r=Me[r]),r){case Me.DT_FLOAT:case Me.DT_HALF:return"float32";case Me.DT_INT32:case Me.DT_INT64:case Me.DT_INT8:case Me.DT_UINT8:return"int32";case Me.DT_BOOL:return"bool";case Me.DT_DOUBLE:return"float32";case Me.DT_STRING:return"string";case Me.DT_COMPLEX64:case Me.DT_COMPLEX128:return"complex64";default:return null}}function SE(r,t,e){let o=r[t];return o&&o.func?o.func.name:e}function nf(r,t,e){let o=r[t];return o&&o.type?vg(o.type):e}function sf(r,t,e){let o=r[t];return o&&o.list&&o.list.type?o.list.type.map(n=>vg(n)):e}function NE(r){if(!r.unknownRank)return r.dim!=null?r.dim.map(t=>typeof t.size=="number"?t.size:parseInt(t.size,10)):[]}function af(r,t,e){let o=r[t];return o&&o.shape?NE(o.shape):e}function cf(r,t,e){let o=r[t];return o?((o.list.f&&o.list.f.length?o.list.f:o.list.i)||[]).map(n=>typeof n=="number"?n:parseInt(n,10)):e}function lf(r,t,e,o=!1){let n=r[t];return n&&n.list&&n.list.s?n.list.s.map(s=>wE(s,o)):e}function uf(r,t,e){let o=r[t];return o&&o.list&&o.list.shape?o.list.shape.map(n=>NE(n)):e}function pf(r,t,e){let o=r[t];return o&&o.list&&o.list.b?o.list.b:e}var mf=class{constructor(t,e,o){this.node=t,this.tensorMap=e,this.context=o,this.inputs=[],this.attrs={},this.inputs=t.inputNames.map(n=>this.getInput(n)),t.rawAttrs!=null&&(this.attrs=Object.keys(t.rawAttrs).reduce((n,s)=>(n[s]=this.getAttr(s),n),{}))}getInput(t){return re(t,this.tensorMap,this.context)}getAttr(t,e){let o=this.node.rawAttrs[t];if(o.tensor!=null)return re(t,this.tensorMap,this.context);if(o.i!=null||o.f!=null)return of(this.node.rawAttrs,t,e);if(o.s!=null)return ef(this.node.rawAttrs,t,e);if(o.b!=null)return rf(this.node.rawAttrs,t,e);if(o.shape!=null)return af(this.node.rawAttrs,t,e);if(o.type!=null)return nf(this.node.rawAttrs,t,e);if(o.list!=null){if(o.list.i!=null||o.list.f!=null)return cf(this.node.rawAttrs,t,e);if(o.list.s!=null)return lf(this.node.rawAttrs,t,e);if(o.list.shape!=null)return uf(this.node.rawAttrs,t,e);if(o.list.b!=null)return pf(this.node.rawAttrs,t,e);if(o.list.type!=null)return sf(this.node.rawAttrs,t,e)}return e}};var Tt={};_t(Tt,{OP_SCOPE_SUFFIX:()=>Qf,abs:()=>ue,acos:()=>Lx,acosh:()=>Bx,add:()=>st,addN:()=>Vx,all:()=>Mx,any:()=>zx,argMax:()=>Wx,argMin:()=>Gx,asin:()=>Ux,asinh:()=>Hx,atan:()=>Kx,atan2:()=>qx,atanh:()=>jx,avgPool:()=>Ml,avgPool3d:()=>Zx,basicLSTMCell:()=>Qx,batchNorm:()=>Io,batchNorm2d:()=>ty,batchNorm3d:()=>ey,batchNorm4d:()=>ry,batchToSpaceND:()=>zl,bincount:()=>Wl,bitwiseAnd:()=>oy,booleanMaskAsync:()=>o_,broadcastArgs:()=>ny,broadcastTo:()=>vo,buffer:()=>rt,cast:()=>kt,ceil:()=>sy,clipByValue:()=>ay,clone:()=>He,complex:()=>Ae,concat:()=>Ot,concat1d:()=>iy,concat2d:()=>cy,concat3d:()=>ly,concat4d:()=>uy,conv1d:()=>py,conv2d:()=>ko,conv2dTranspose:()=>my,conv3d:()=>fy,conv3dTranspose:()=>hy,cos:()=>gy,cosh:()=>xy,cosineWindow:()=>Ec,cumprod:()=>yy,cumsum:()=>by,denseBincount:()=>Cy,depthToSpace:()=>Sy,depthwiseConv2d:()=>bi,diag:()=>wy,dilation2d:()=>Ny,div:()=>St,divNoNan:()=>Iy,dot:()=>vy,dropout:()=>h_,einsum:()=>Eo,elu:()=>Kl,enclosingPowerOfTwo:()=>Sd,ensureShape:()=>ky,equal:()=>Hl,erf:()=>Ey,euclideanNorm:()=>Ay,exp:()=>cr,expandDims:()=>Cr,expm1:()=>Dy,eye:()=>Yl,fft:()=>wi,fill:()=>Fr,floor:()=>Zl,floorDiv:()=>Ll,fused:()=>wd,gather:()=>Ql,gatherND:()=>f_,greater:()=>es,greaterEqual:()=>Jl,ifft:()=>is,imag:()=>Ro,image:()=>bF,inTopKAsync:()=>x_,irfft:()=>wu,isFinite:()=>_y,isInf:()=>Fy,isNaN:()=>Oy,leakyRelu:()=>tu,less:()=>Cc,lessEqual:()=>Ci,linalg:()=>CF,linspace:()=>Py,localResponseNormalization:()=>Ly,log:()=>eo,log1p:()=>ru,logSigmoid:()=>Vy,logSoftmax:()=>My,logSumExp:()=>su,logicalAnd:()=>rs,logicalNot:()=>au,logicalOr:()=>iu,logicalXor:()=>zy,losses:()=>SF,lowerBound:()=>Wy,matMul:()=>Et,max:()=>Pr,maxPool:()=>lu,maxPool3d:()=>Gy,maxPoolWithArgmax:()=>Uy,maximum:()=>uu,mean:()=>os,meshgrid:()=>Hy,min:()=>xc,minimum:()=>ns,mirrorPad:()=>Ky,mod:()=>qy,moments:()=>jy,movingAverage:()=>a_,mul:()=>q,multiRNNCell:()=>Xy,multinomial:()=>Yy,neg:()=>xe,norm:()=>ts,notEqual:()=>pu,oneHot:()=>Zy,ones:()=>Lr,onesLike:()=>Qy,op:()=>T,outerProduct:()=>Jy,pad:()=>Br,pad1d:()=>tb,pad2d:()=>eb,pad3d:()=>rb,pad4d:()=>ob,pool:()=>nb,pow:()=>to,prelu:()=>fu,print:()=>Pl,prod:()=>sb,raggedGather:()=>ab,raggedRange:()=>ib,raggedTensorToTensor:()=>cb,rand:()=>lb,randomGamma:()=>vb,randomNormal:()=>yu,randomStandardNormal:()=>kb,randomUniform:()=>Si,randomUniformInt:()=>Eb,range:()=>Ao,real:()=>ro,reciprocal:()=>$b,relu:()=>Do,relu6:()=>bu,reshape:()=>P,reverse:()=>tr,reverse1d:()=>Rb,reverse2d:()=>Ab,reverse3d:()=>Db,reverse4d:()=>_b,rfft:()=>Ni,round:()=>Cu,rsqrt:()=>Fb,scalar:()=>ct,scatterND:()=>c_,searchSorted:()=>Nc,selu:()=>Ob,separableConv2d:()=>Pb,setdiff1dAsync:()=>Lb,sigmoid:()=>_r,sign:()=>Bb,signal:()=>yF,sin:()=>Vb,sinh:()=>Mb,slice:()=>wt,slice1d:()=>zb,slice2d:()=>Wb,slice3d:()=>Gb,slice4d:()=>Ub,softmax:()=>Hb,softplus:()=>nu,spaceToBatchND:()=>mu,sparse:()=>wF,sparseToDense:()=>p_,spectral:()=>xF,split:()=>oo,sqrt:()=>_e,square:()=>pe,squaredDifference:()=>Nu,squeeze:()=>Ti,stack:()=>ke,step:()=>Tu,stridedSlice:()=>Kb,string:()=>NF,sub:()=>ut,sum:()=>$t,tan:()=>qb,tanh:()=>fc,tensor:()=>ve,tensor1d:()=>me,tensor2d:()=>_o,tensor3d:()=>jb,tensor4d:()=>Cd,tensor5d:()=>Xb,tensor6d:()=>Yb,tensorScatterUpdate:()=>Jb,tile:()=>$o,topk:()=>t0,transpose:()=>ku,truncatedNormal:()=>e0,unique:()=>r0,unsortedSegmentSum:()=>o0,unstack:()=>er,upperBound:()=>n0,variable:()=>s0,where:()=>Je,whereAsync:()=>vu,zeros:()=>lr,zerosLike:()=>ne});var TE=(r,t,e,o=Tt)=>{switch(r.op){case"BiasAdd":case"AddV2":case"Add":return[o.add(C("a",r,t,e),C("b",r,t,e))];case"AddN":return[o.addN(C("tensors",r,t,e))];case"FloorMod":case"Mod":return[o.mod(C("a",r,t,e),C("b",r,t,e))];case"Mul":return[o.mul(C("a",r,t,e),C("b",r,t,e))];case"RealDiv":case"Div":return[o.div(C("a",r,t,e),C("b",r,t,e))];case"DivNoNan":return[o.divNoNan(C("a",r,t,e),C("b",r,t,e))];case"FloorDiv":return[o.floorDiv(C("a",r,t,e),C("b",r,t,e))];case"Sub":return[o.sub(C("a",r,t,e),C("b",r,t,e))];case"Minimum":return[o.minimum(C("a",r,t,e),C("b",r,t,e))];case"Maximum":return[o.maximum(C("a",r,t,e),C("b",r,t,e))];case"Pow":return[o.pow(C("a",r,t,e),C("b",r,t,e))];case"SquaredDifference":return[o.squaredDifference(C("a",r,t,e),C("b",r,t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};var IE=(r,t,e,o=Tt)=>{switch(r.op){case"Abs":case"ComplexAbs":return[o.abs(C("x",r,t,e))];case"Acos":return[o.acos(C("x",r,t,e))];case"Acosh":return[o.acosh(C("x",r,t,e))];case"Asin":return[o.asin(C("x",r,t,e))];case"Asinh":return[o.asinh(C("x",r,t,e))];case"Atan":return[o.atan(C("x",r,t,e))];case"Atan2":return[o.atan2(C("x",r,t,e),C("y",r,t,e))];case"Atanh":return[o.atanh(C("x",r,t,e))];case"Ceil":return[o.ceil(C("x",r,t,e))];case"Complex":return[o.complex(C("real",r,t,e),C("imag",r,t,e))];case"Cos":return[o.cos(C("x",r,t,e))];case"Cosh":return[o.cosh(C("x",r,t,e))];case"Elu":return[o.elu(C("x",r,t,e))];case"Erf":return[o.erf(C("x",r,t,e))];case"Exp":return[o.exp(C("x",r,t,e))];case"Expm1":return[o.expm1(C("x",r,t,e))];case"Floor":return[o.floor(C("x",r,t,e))];case"Log":return[o.log(C("x",r,t,e))];case"Log1p":return[o.log1p(C("x",r,t,e))];case"Imag":return[o.imag(C("x",r,t,e))];case"Neg":return[o.neg(C("x",r,t,e))];case"Reciprocal":return[o.reciprocal(C("x",r,t,e))];case"Real":return[o.real(C("x",r,t,e))];case"Relu":return[o.relu(C("x",r,t,e))];case"Round":return[o.round(C("x",r,t,e))];case"Selu":return[o.selu(C("x",r,t,e))];case"Sigmoid":return[o.sigmoid(C("x",r,t,e))];case"Sin":return[o.sin(C("x",r,t,e))];case"Sign":return[o.sign(C("x",r,t,e))];case"Sinh":return[o.sinh(C("x",r,t,e))];case"Softplus":return[o.softplus(C("x",r,t,e))];case"Sqrt":return[o.sqrt(C("x",r,t,e))];case"Square":return[o.square(C("x",r,t,e))];case"Tanh":return[o.tanh(C("x",r,t,e))];case"Tan":return[o.tan(C("x",r,t,e))];case"ClipByValue":return[o.clipByValue(C("x",r,t,e),C("clipValueMin",r,t,e),C("clipValueMax",r,t,e))];case"Relu6":return[o.relu6(C("x",r,t,e))];case"Rsqrt":return[o.rsqrt(re(r.inputNames[0],t,e))];case"LeakyRelu":return[o.leakyRelu(C("x",r,t,e),C("alpha",r,t,e))];case"Prelu":return[o.prelu(C("x",r,t,e),C("alpha",r,t,e))];case"IsNan":return[o.isNaN(re(r.inputNames[0],t,e))];case"IsInf":return[o.isInf(re(r.inputNames[0],t,e))];case"IsFinite":return[o.isFinite(re(r.inputNames[0],t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};function Ye(r,t,e=""){if(!(typeof r=="number"||typeof t=="number")){y.assert(r.length===t.length,()=>e+` Shapes ${r} and ${t} must match`);for(let o=0;o<r.length;o++){let n=r[o],s=t[o];y.assert(n<0||s<0||n===s,()=>e+` Shapes ${r} and ${t} must match`)}}}function vE(r){return!(typeof r=="number"||r.some(t=>t<0))}function Zi(r,t,e){let o=ff(r,e),n=!vE(o);if(n&&t.length===0)throw new Error(`Tried to calculate elements of an empty list with non-fully-defined elementShape: ${o}`);if(n&&t.forEach(s=>{o=ff(s.shape,o)}),!vE(o))throw new Error(`Non-fully-defined elementShape: ${o}`);return o}function ff(r,t){if(typeof r=="number")return t;if(typeof t=="number")return r;if(r.length!==t.length)throw new Error(`Incompatible ranks during merge: ${r} vs. ${t}`);let e=[];for(let o=0;o<r.length;++o){let n=r[o],s=t[o];if(n>=0&&s>=0&&n!==s)throw new Error(`Incompatible shape during merge: ${r} vs. ${t}`);e[o]=n>=0?n:s}return e}var df=class{constructor(t,e,o,n,s,a,i){this.name=t,this.dtype=e,this.maxSize=o,this.elementShape=n,this.identicalElementShapes=s,this.dynamicSize=a,this.clearAfterRead=i,this.tensors=[],this.closed_=!1,this.idTensor=ct(0),De(this.idTensor)}get id(){return this.idTensor.id}get closed(){return this.closed_}clearAndClose(t){this.tensors.forEach(e=>{(t==null||!t.has(e.tensor.id))&&e.tensor.dispose()}),this.tensors=[],this.closed_=!0,this.idTensor.dispose()}size(){return this.tensors.length}read(t){if(this.closed_)throw new Error(`TensorArray ${this.name} has already been closed.`);if(t<0||t>=this.size())throw new Error(`Tried to read from index ${t}, but array size is: ${this.size()}`);let e=this.tensors[t];if(e.cleared)throw new Error(`TensorArray ${this.name}: Could not read index ${t} twice because it was cleared after a previous read (perhaps try setting clear_after_read = false?).`);return this.clearAfterRead&&(e.cleared=!0),e.read=!0,e.tensor}readMany(t){return t.map(e=>this.read(e))}write(t,e){if(this.closed_)throw new Error(`TensorArray ${this.name} has already been closed.`);if(t<0||!this.dynamicSize&&t>=this.maxSize)throw new Error(`Tried to write to index ${t}, but array is not resizeable and size is: ${this.maxSize}`);let o=this.tensors[t]||{};if(e.dtype!==this.dtype)throw new Error(`TensorArray ${this.name}: Could not write to TensorArray index ${t},
          because the value dtype is ${e.dtype}, but TensorArray dtype is ${this.dtype}.`);if(this.size()===0&&(this.elementShape==null||this.elementShape.length===0)&&(this.elementShape=e.shape),Ye(this.elementShape,e.shape,`TensorArray ${this.name}: Could not write to TensorArray index ${t}.`),o.read)throw new Error(`TensorArray ${this.name}: Could not write to TensorArray index ${t}, because it has already been read.`);if(o.written)throw new Error(`TensorArray ${this.name}: Could not write to TensorArray index ${t}, because it has already been written.`);o.tensor=e,De(e),o.written=!0,this.tensors[t]=o}writeMany(t,e){if(t.length!==e.length)throw new Error(`TensorArray ${this.name}: could not write multiple tensors,because the index size: ${t.length} is not the same as tensors size: ${e.length}.`);t.forEach((o,n)=>this.write(o,e[n]))}gather(t,e){if(e&&e!==this.dtype)throw new Error(`TensorArray dtype is ${this.dtype} but gather requested dtype ${e}`);if(t)t=t.slice(0,this.size());else{t=[];for(let n=0;n<this.size();n++)t.push(n)}if(t.length===0)return ve([],[0].concat(this.elementShape));let o=this.readMany(t);return Ye(this.elementShape,o[0].shape,"TensorArray shape mismatch: "),ke(o,0)}concat(t){if(t&&t!==this.dtype)throw new Error(`TensorArray dtype is ${this.dtype} but concat requested dtype ${t}`);if(this.size()===0)return ve([],[0].concat(this.elementShape));let e=[];for(let n=0;n<this.size();n++)e.push(n);let o=this.readMany(e);return Ye(this.elementShape,o[0].shape,`TensorArray shape mismatch: tensor array shape (${this.elementShape}) vs first tensor shape (${o[0].shape})`),Ot(o,0)}scatter(t,e){if(e.dtype!==this.dtype)throw new Error(`TensorArray dtype is ${this.dtype} but tensor has dtype ${e.dtype}`);if(t.length!==e.shape[0])throw new Error(`Expected len(indices) == tensor.shape[0], but saw: ${t.length} vs. ${e.shape[0]}`);let o=Math.max(...t);if(!this.dynamicSize&&o>=this.maxSize)throw new Error(`Max index must be < array size (${o}  vs. ${this.maxSize})`);this.writeMany(t,er(e,0))}split(t,e){if(e.dtype!==this.dtype)throw new Error(`TensorArray dtype is ${this.dtype} but tensor has dtype ${e.dtype}`);let o=0,n=t.map(c=>(o+=c,o));if(o!==e.shape[0])throw new Error(`Expected sum of lengths to be equal to
          tensor.shape[0], but sum of lengths is
        ${o}, and tensor's shape is: ${e.shape}`);if(!this.dynamicSize&&t.length!==this.maxSize)throw new Error(`TensorArray's size is not equal to the size of lengths (${this.maxSize} vs. ${t.length}), and the TensorArray is not marked as dynamically resizeable`);let s=o===0?0:e.size/o,a=[];dt(()=>{e=P(e,[1,o,s]);for(let c=0;c<t.length;++c){let u=[0,c===0?0:n[c-1],0],p=[1,t[c],s];a[c]=P(wt(e,u,p),this.elementShape)}return a});let i=[];for(let c=0;c<t.length;c++)i[c]=c;this.writeMany(i,a)}};var Qi=class r{get id(){return this.idTensor.id}constructor(t,e,o,n=-1){this.tensors=t,this.elementShape=e,this.elementDtype=o,t?.forEach(s=>{if(o!==s.dtype)throw new Error(`Invalid data types; op elements ${o}, but list elements ${s.dtype}`);Ye(e,s.shape,"TensorList shape mismatch: "),De(s)}),this.idTensor=ct(0),this.maxNumElements=n,De(this.idTensor)}copy(){return new r([...this.tensors],this.elementShape,this.elementDtype)}clearAndClose(t){this.tensors.forEach(e=>{(t==null||!t.has(e.id))&&e.dispose()}),this.tensors.length=0,this.idTensor.dispose()}size(){return this.tensors.length}stack(t,e,o=-1){if(e!==this.elementDtype)throw new Error(`Invalid data types; op elements ${e}, but list elements ${this.elementDtype}`);if(o!==-1&&this.tensors.length!==o)throw new Error(`Operation expected a list with ${o} elements but got a list with ${this.tensors.length} elements.`);Ye(t,this.elementShape,"TensorList shape mismatch: ");let n=Zi(this.elementShape,this.tensors,t);return dt(()=>{let s=this.tensors.map(a=>P(a,n));return ke(s,0)})}popBack(t,e){if(e!==this.elementDtype)throw new Error(`Invalid data types; op elements ${e}, but list elements ${this.elementDtype}`);if(this.size()===0)throw new Error("Trying to pop from an empty list.");let o=Zi(this.elementShape,this.tensors,t),n=this.tensors.pop();return n.kept=!1,Ye(n.shape,t,"TensorList shape mismatch: "),P(n,o)}pushBack(t){if(t.dtype!==this.elementDtype)throw new Error(`Invalid data types; op elements ${t.dtype}, but list elements ${this.elementDtype}`);if(Ye(t.shape,this.elementShape,"TensorList shape mismatch: "),this.maxNumElements===this.size())throw new Error("Trying to push element into a full list.");De(t),this.tensors.push(t)}resize(t){if(t<0)throw new Error(`TensorListResize expects size to be non-negative. Got: ${t}`);if(this.maxNumElements!==-1&&t>this.maxNumElements)throw new Error(`TensorListResize input size ${t} is greater maxNumElement ${this.maxNumElements}.`);let e=new r([],this.elementShape,this.elementDtype,this.maxNumElements);e.tensors.length=t;for(let o=0;o<Math.min(this.tensors.length,t);++o)e.tensors[o]=this.tensors[o];return e}getItem(t,e,o){if(o!==this.elementDtype)throw new Error(`Invalid data types; op elements ${o}, but list elements ${this.elementDtype}`);if(t<0||t>this.tensors.length)throw new Error(`Trying to access element ${t} in a list with ${this.tensors.length} elements.`);if(this.tensors[t]==null)throw new Error(`element at index ${t} is null.`);Ye(this.tensors[t].shape,e,"TensorList shape mismatch: ");let n=Zi(this.elementShape,this.tensors,e);return P(this.tensors[t],n)}setItem(t,e){if(e.dtype!==this.elementDtype)throw new Error(`Invalid data types; op elements ${e.dtype}, but list elements ${this.elementDtype}`);if(t<0||this.maxNumElements!==-1&&t>=this.maxNumElements)throw new Error(`Trying to set element ${t} in a list with max ${this.maxNumElements} elements.`);Ye(this.elementShape,e.shape,"TensorList shape mismatch: "),De(e),this.tensors[t]!=null&&(this.tensors[t].kept=!1),this.tensors[t]=e}gather(t,e,o){if(e!==this.elementDtype)throw new Error(`Invalid data types; op elements ${e}, but list elements ${this.elementDtype}`);Ye(this.elementShape,o,"TensorList shape mismatch: "),t=t.slice(0,this.size());let n=Zi(this.elementShape,this.tensors,o);return t.length===0?ve([],[0].concat(n)):dt(()=>{let s=t.map(a=>P(this.tensors[a],n));return ke(s,0)})}concat(t,e){if(t&&t!==this.elementDtype)throw new Error(`TensorList dtype is ${this.elementDtype} but concat requested dtype ${t}`);Ye(this.elementShape,e,"TensorList shape mismatch: ");let o=Zi(this.elementShape,this.tensors,e);return this.size()===0?ve([],[0].concat(o)):dt(()=>{let n=this.tensors.map(s=>P(s,o));return Ot(n,0)})}};function kE(r,t,e){let o=r.dtype;if(r.shape.length<1)throw new Error(`Tensor must be at least a vector, but saw shape: ${r.shape}`);if(r.dtype!==e)throw new Error(`Invalid data types; op elements ${r.dtype}, but list elements ${e}`);let n=r.shape.slice(1);Ye(n,t,"TensorList shape mismatch: ");let s=er(r);return new Qi(s,t,o)}function EE(r,t,e,o){return new Qi([],r,t,o)}function $E(r,t,e,o){if(t.length!==r.shape[0])throw new Error(`Expected len(indices) == tensor.shape[0], but saw: ${t.length} vs. ${r.shape[0]}`);let n=Math.max(...t);if(o!=null&&o!==-1&&n>=o)throw new Error(`Max index must be < array size (${n}  vs. ${o})`);let s=new Qi([],e,r.dtype,o),a=er(r,0);return t.forEach((i,c)=>{s.setItem(i,a[c])}),s}function RE(r,t,e){let o=0,n=t.map(u=>(o+=u,o));if(o!==r.shape[0])throw new Error(`Expected sum of lengths to be equal to
          tensor.shape[0], but sum of lengths is
        ${o}, and tensor's shape is: ${r.shape}`);let s=r.shape.slice(1),a=ff(s,e),i=o===0?0:r.size/o,c=dt(()=>{let u=[];r=P(r,[1,o,i]);for(let p=0;p<t.length;++p){let f=[0,p===0?0:n[p-1],0],d=[1,t[p],i];u[p]=P(wt(r,f,d),a)}return r.dispose(),u}),l=new Qi([],e,r.dtype,t.length);for(let u=0;u<c.length;u++)l.setItem(u,c[u]);return l}var AE=async(r,t,e)=>{switch(r.op){case"If":case"StatelessIf":{let o=C("thenBranch",r,t,e),n=C("elseBranch",r,t,e),s=C("cond",r,t,e),a=C("args",r,t,e);return(await s.data())[0]?e.functionMap[o].executeFunctionAsync(a,e.tensorArrayMap,e.tensorListMap):e.functionMap[n].executeFunctionAsync(a,e.tensorArrayMap,e.tensorListMap)}case"While":case"StatelessWhile":{let o=C("body",r,t,e),n=C("cond",r,t,e),s=C("args",r,t,e),a=await e.functionMap[n].executeFunctionAsync(s,e.tensorArrayMap,e.tensorListMap),i=s.map(u=>u.id),c=await a[0].data();a.forEach(u=>{!u.kept&&i.indexOf(u.id)===-1&&u.dispose()});let l=s;for(;c[0];){let u=l;l=await e.functionMap[o].executeFunctionAsync(l,e.tensorArrayMap,e.tensorListMap);let p=l.map(f=>f.id);u.forEach(f=>{!f.kept&&i.indexOf(f.id)===-1&&p.indexOf(f.id)===-1&&f.dispose()});let m=await e.functionMap[n].executeFunctionAsync(l,e.tensorArrayMap,e.tensorListMap);c=await m[0].data(),m.forEach(f=>{!f.kept&&i.indexOf(f.id)===-1&&p.indexOf(f.id)===-1&&f.dispose()})}return l}case"LoopCond":{let o=C("pred",r,t,e);return[vr(o)]}case"Switch":{let o=C("pred",r,t,e),n=C("data",r,t,e);return n.kept||(n=vr(n)),(await o.data())[0]?[void 0,n]:[n,void 0]}case"Merge":{let o=r.inputNames.find(n=>re(n,t,e)!==void 0);if(o){let n=re(o,t,e);return[vr(n)]}return}case"Enter":{let o=C("frameName",r,t,e),n=C("tensor",r,t,e);return e.enterFrame(o),[vr(n)]}case"Exit":{let o=C("tensor",r,t,e);return e.exitFrame(),[vr(o)]}case"NextIteration":{let o=C("tensor",r,t,e);return e.nextIteration(),[vr(o)]}case"TensorArrayV3":{let o=C("size",r,t,e),n=C("dtype",r,t,e),s=C("elementShape",r,t,e),a=C("dynamicSize",r,t,e),i=C("clearAfterRead",r,t,e),c=C("identicalElementShapes",r,t,e),l=C("name",r,t,e),u=new df(l,n,o,s,c,a,i);return e.addTensorArray(u),[u.idTensor,ct(1)]}case"TensorArrayWriteV3":{let o=C("tensorArrayId",r,t,e),n=C("index",r,t,e),s=C("tensor",r,t,e),a=e.getTensorArray(o.id);return a.write(n,s),[a.idTensor]}case"TensorArrayReadV3":{let o=C("tensorArrayId",r,t,e),n=C("index",r,t,e);return[e.getTensorArray(o.id).read(n)]}case"TensorArrayGatherV3":{let o=C("tensorArrayId",r,t,e),n=C("indices",r,t,e),s=C("dtype",r,t,e);return[e.getTensorArray(o.id).gather(n,s)]}case"TensorArrayScatterV3":{let o=C("tensorArrayId",r,t,e),n=C("indices",r,t,e),s=C("tensor",r,t,e),a=e.getTensorArray(o.id);return a.scatter(n,s),[a.idTensor]}case"TensorArrayConcatV3":{let o=C("tensorArrayId",r,t,e),n=e.getTensorArray(o.id),s=C("dtype",r,t,e);return[n.concat(s)]}case"TensorArraySplitV3":{let o=C("tensorArrayId",r,t,e),n=C("tensor",r,t,e),s=C("lengths",r,t,e),a=e.getTensorArray(o.id);return a.split(s,n),[a.idTensor]}case"TensorArraySizeV3":{let o=C("tensorArrayId",r,t,e),n=e.getTensorArray(o.id);return[ct(n.size(),"int32")]}case"TensorArrayCloseV3":{let o=C("tensorArrayId",r,t,e),n=e.getTensorArray(o.id);return n.clearAndClose(),[n.idTensor]}case"TensorListSetItem":{let o=C("tensorListId",r,t,e),n=C("index",r,t,e),s=C("tensor",r,t,e),a=e.getTensorList(o.id);return a.setItem(n,s),[a.idTensor]}case"TensorListGetItem":{let o=C("tensorListId",r,t,e),n=C("index",r,t,e),s=C("elementShape",r,t,e),a=C("elementDType",r,t,e);return[e.getTensorList(o.id).getItem(n,s,a)]}case"TensorListScatterV2":case"TensorListScatter":{let o=C("indices",r,t,e),n=C("tensor",r,t,e),s=C("elementShape",r,t,e),a=C("numElements",r,t,e),i=$E(n,o,s,a);return e.addTensorList(i),[i.idTensor]}case"TensorListReserve":case"EmptyTensorList":{let o=C("elementShape",r,t,e),n=C("elementDType",r,t,e),s;r.op==="TensorListReserve"?s="numElements":s="maxNumElements";let a=C(s,r,t,e),i=r.op==="TensorListReserve"?-1:a,c=EE(o,n,a,i);return e.addTensorList(c),[c.idTensor]}case"TensorListGather":{let o=C("tensorListId",r,t,e),n=C("indices",r,t,e),s=C("elementShape",r,t,e),a=C("elementDType",r,t,e);return[e.getTensorList(o.id).gather(n,a,s)]}case"TensorListStack":{let o=C("tensorListId",r,t,e),n=C("elementShape",r,t,e),s=C("elementDType",r,t,e),a=C("numElements",r,t,e);return[e.getTensorList(o.id).stack(n,s,a)]}case"TensorListFromTensor":{let o=C("tensor",r,t,e),n=C("elementShape",r,t,e),s=C("elementDType",r,t,e),a=kE(o,n,s);return e.addTensorList(a),[a.idTensor]}case"TensorListConcat":case"TensorListConcatV2":{let o=C("tensorListId",r,t,e),n=e.getTensorList(o.id),s=C("dtype",r,t,e),a=C("elementShape",r,t,e);return[n.concat(s,a)]}case"TensorListPushBack":{let o=C("tensorListId",r,t,e),n=C("tensor",r,t,e),s=e.getTensorList(o.id);return s.pushBack(n),[s.idTensor]}case"TensorListPopBack":{let o=C("tensorListId",r,t,e),n=C("elementShape",r,t,e),s=C("elementDType",r,t,e);return[e.getTensorList(o.id).popBack(n,s)]}case"TensorListSplit":{let o=C("tensor",r,t,e),n=C("elementShape",r,t,e),s=C("lengths",r,t,e),a=RE(o,s,n);return e.addTensorList(a),[a.idTensor]}case"TensorListLength":{let o=C("tensorListId",r,t,e),n=e.getTensorList(o.id);return[ct(n.size(),"int32")]}case"TensorListResize":{let o=C("tensorListId",r,t,e),n=C("size",r,t,e),a=e.getTensorList(o.id).resize(n);return e.addTensorList(a),[a.idTensor]}default:throw TypeError(`Node type ${r.op} is not implemented`)}};function DE(r,t,e){let[o,n]=C("fusedOps",r,t,e),s=o==="biasadd",a=!s,i=n==="prelu",c=o==="fusedbatchnorm",l=C("numArgs",r,t,e);if(s){if(i&&l!==2)throw new Error("FusedConv2d and DepthwiseConv2d with BiasAdd and Prelu must have two extra arguments: bias and alpha.");if(!i&&s&&l!==1)throw new Error("FusedConv2d and DepthwiseConv2d with BiasAdd must have one extra argument: bias.")}if(c)throw new Error("FusedConv2d and DepthwiseConv2d with FusedBatchNorm is not supported");let u=C("strides",r,t,e),p=el(r,t,e),m=C("dataFormat",r,t,e).toUpperCase(),f=C("dilations",r,t,e),[d,g]=C("args",r,t,e);a&&(g=d,d=void 0);let h=C("leakyreluAlpha",r,t,e);return{stride:u,pad:p,dataFormat:m,dilations:f,biasArg:d,preluArg:g,activationFunc:n,leakyreluAlpha:h}}var _E=(r,t,e,o=Tt)=>{switch(r.op){case"Conv1D":{let n=C("stride",r,t,e),s=C("pad",r,t,e),a=C("dataFormat",r,t,e).toUpperCase(),i=C("dilation",r,t,e);return[o.conv1d(C("x",r,t,e),C("filter",r,t,e),n,s,a,i)]}case"Conv2D":{let n=C("strides",r,t,e),s=el(r,t,e),a=C("dataFormat",r,t,e).toUpperCase(),i=C("dilations",r,t,e);return[o.conv2d(C("x",r,t,e),C("filter",r,t,e),[n[1],n[2]],s,a,[i[1],i[2]])]}case"_FusedConv2D":{let{stride:n,pad:s,dataFormat:a,dilations:i,biasArg:c,preluArg:l,activationFunc:u,leakyreluAlpha:p}=DE(r,t,e);return[o.fused.conv2d({x:C("x",r,t,e),filter:C("filter",r,t,e),strides:[n[1],n[2]],pad:s,dataFormat:a,dilations:[i[1],i[2]],bias:c,activation:u,preluActivationWeights:l,leakyreluAlpha:p})]}case"FusedDepthwiseConv2dNative":{let{stride:n,pad:s,dataFormat:a,dilations:i,biasArg:c,preluArg:l,activationFunc:u,leakyreluAlpha:p}=DE(r,t,e);return[o.fused.depthwiseConv2d({x:C("x",r,t,e),filter:C("filter",r,t,e),strides:[n[1],n[2]],pad:s,dataFormat:a,dilations:[i[1],i[2]],bias:c,activation:u,preluActivationWeights:l,leakyreluAlpha:p})]}case"Conv2DBackpropInput":case"Conv2dTranspose":{let n=C("outputShape",r,t,e),s=C("strides",r,t,e),a=el(r,t,e);return[o.conv2dTranspose(C("x",r,t,e),C("filter",r,t,e),n,[s[1],s[2]],a)]}case"DepthwiseConv2dNative":case"DepthwiseConv2d":{let n=C("strides",r,t,e),s=el(r,t,e),a=C("dilations",r,t,e),i=C("dataFormat",r,t,e).toUpperCase();return[o.depthwiseConv2d(C("input",r,t,e),C("filter",r,t,e),[n[1],n[2]],s,i,[a[1],a[2]])]}case"Conv3D":{let n=C("strides",r,t,e),s=C("pad",r,t,e),a=C("dataFormat",r,t,e).toUpperCase(),i=C("dilations",r,t,e);return[o.conv3d(C("x",r,t,e),C("filter",r,t,e),[n[1],n[2],n[3]],s,a,[i[1],i[2],i[3]])]}case"AvgPool":{let n=C("strides",r,t,e),s=C("pad",r,t,e),a=C("kernelSize",r,t,e);return[o.avgPool(C("x",r,t,e),[a[1],a[2]],[n[1],n[2]],s)]}case"MaxPool":{let n=C("strides",r,t,e),s=C("pad",r,t,e),a=C("kernelSize",r,t,e);return[o.maxPool(C("x",r,t,e),[a[1],a[2]],[n[1],n[2]],s)]}case"MaxPoolWithArgmax":{let n=C("strides",r,t,e),s=C("pad",r,t,e),a=C("kernelSize",r,t,e),i=C("includeBatchInIndex",r,t,e),{result:c,indexes:l}=o.maxPoolWithArgmax(C("x",r,t,e),[a[1],a[2]],[n[1],n[2]],s,i);return[c,l]}case"AvgPool3D":{let n=C("strides",r,t,e),s=C("pad",r,t,e),a=C("kernelSize",r,t,e);return[o.avgPool3d(C("x",r,t,e),[a[1],a[2],a[3]],[n[1],n[2],n[3]],s)]}case"MaxPool3D":{let n=C("strides",r,t,e),s=C("pad",r,t,e),a=C("kernelSize",r,t,e);return[o.maxPool3d(C("x",r,t,e),[a[1],a[2],a[3]],[n[1],n[2],n[3]],s)]}case"Dilation2D":{let n=C("strides",r,t,e),s=C("pad",r,t,e),a=C("dilations",r,t,e),i=n[1],c=n[2],l=a[1],u=a[2];return[o.dilation2d(C("x",r,t,e),C("filter",r,t,e),[i,c],s,[l,u],"NHWC")]}default:throw TypeError(`Node type ${r.op} is not implemented`)}};var FE=(r,t,e,o=Tt)=>{switch(r.op){case"Fill":{let n=C("shape",r,t,e),s=C("dtype",r,t,e),a=C("value",r,t,e);return[o.fill(n,a,s)]}case"LinSpace":{let n=C("start",r,t,e),s=C("stop",r,t,e),a=C("num",r,t,e);return[o.linspace(n,s,a)]}case"Multinomial":{let n=C("logits",r,t,e),s=C("numSamples",r,t,e),a=C("seed",r,t,e);return[o.multinomial(n,s,a)]}case"OneHot":{let n=C("indices",r,t,e),s=C("depth",r,t,e),a=C("onValue",r,t,e),i=C("offValue",r,t,e),c=C("dtype",r,t,e);return[o.oneHot(n,s,a,i,c)]}case"Ones":return[o.ones(C("shape",r,t,e),C("dtype",r,t,e))];case"OnesLike":return[o.onesLike(C("x",r,t,e))];case"RandomStandardNormal":return[o.randomStandardNormal(C("shape",r,t,e),C("dtype",r,t,e),C("seed",r,t,e))];case"RandomUniform":return[o.randomUniform(C("shape",r,t,e),C("minval",r,t,e),C("maxval",r,t,e),C("dtype",r,t,e))];case"RandomUniformInt":return[o.randomUniformInt(C("shape",r,t,e),C("minval",r,t,e),C("maxval",r,t,e),C("seed",r,t,e))];case"Range":{let n=C("start",r,t,e),s=C("stop",r,t,e),a=C("step",r,t,e);return[o.range(n,s,a,C("dtype",r,t,e))]}case"TruncatedNormal":{let n=C("shape",r,t,e),s=C("mean",r,t,e),a=C("stdDev",r,t,e),i=C("seed",r,t,e);return[o.truncatedNormal(n,s,a,C("dtype",r,t,e),i)]}case"Zeros":return[o.zeros(C("shape",r,t,e),C("dtype",r,t,e))];case"ZerosLike":return[o.zerosLike(C("x",r,t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};function kg(r,t,e){let o=C("boxes",r,t,e),n=C("scores",r,t,e),s=C("maxOutputSize",r,t,e),a=C("iouThreshold",r,t,e),i=C("scoreThreshold",r,t,e),c=C("softNmsSigma",r,t,e);return{boxes:o,scores:n,maxOutputSize:s,iouThreshold:a,scoreThreshold:i,softNmsSigma:c}}var OE=async(r,t,e,o,n=Tt)=>{switch(r.op){case"NonMaxSuppressionV5":{let{boxes:s,scores:a,maxOutputSize:i,iouThreshold:c,scoreThreshold:l,softNmsSigma:u}=kg(r,t,e),p=await n.image.nonMaxSuppressionWithScoreAsync(s,a,i,c,l,u);return[p.selectedIndices,p.selectedScores]}case"NonMaxSuppressionV4":{let{boxes:s,scores:a,maxOutputSize:i,iouThreshold:c,scoreThreshold:l}=kg(r,t,e),u=C("padToMaxOutputSize",r,t,e),p=await n.image.nonMaxSuppressionPaddedAsync(s,a,i,c,l,u);return[p.selectedIndices,p.validOutputs]}case"NonMaxSuppressionV3":case"NonMaxSuppressionV2":{let{boxes:s,scores:a,maxOutputSize:i,iouThreshold:c,scoreThreshold:l}=kg(r,t,e);return[await n.image.nonMaxSuppressionAsync(s,a,i,c,l)]}case"Where":{let s=n.cast(C("condition",r,t,e),"bool"),a=[await n.whereAsync(s)];return s.dispose(),a}case"ListDiff":return n.setdiff1dAsync(C("x",r,t,e),C("y",r,t,e));default:throw TypeError(`Node type ${r.op} is not implemented`)}};var PE=(r,t,e,o=Tt)=>{switch(r.op){case"LowerBound":{let n=C("sortedSequence",r,t,e),s=C("values",r,t,e);return[o.lowerBound(n,s)]}case"TopKV2":{let n=C("x",r,t,e),s=C("k",r,t,e),a=C("sorted",r,t,e),i=o.topk(n,s,a);return[i.values,i.indices]}case"UpperBound":{let n=C("sortedSequence",r,t,e),s=C("values",r,t,e);return[o.upperBound(n,s)]}case"Unique":{let n=C("x",r,t,e),s=o.unique(n);return[s.values,s.indices]}case"UniqueV2":{let n=C("x",r,t,e),s=C("axis",r,t,e),a=o.unique(n,s);return[a.values,a.indices]}default:throw TypeError(`Node type ${r.op} is not implemented`)}};var LE=(r,t,e,o=Tt)=>{switch(r.op){case"Const":return t[r.name];case"PlaceholderWithDefault":let n=C("default",r,t,e);return[re(r.name,t,e)||n];case"Placeholder":return[re(r.name,t,e)];case"Identity":case"StopGradient":case"FakeQuantWithMinMaxVars":{let u=C("x",r,t,e);return[vr(u)]}case"IdentityN":return C("x",r,t,e).map(u=>vr(u));case"Snapshot":let s=C("x",r,t,e);return[vr(s)];case"Shape":return[o.tensor1d(C("x",r,t,e).shape,"int32")];case"ShapeN":return C("x",r,t,e).map(u=>o.tensor1d(u.shape));case"Size":return[o.scalar(C("x",r,t,e).size,"int32")];case"Rank":return[o.scalar(C("x",r,t,e).rank,"int32")];case"NoOp":return[o.scalar(1)];case"Print":let a=C("x",r,t,e),i=C("data",r,t,e),c=C("message",r,t,e),l=C("summarize",r,t,e);console.warn("The graph has a tf.print() operation,usually used for debugging, which slows down performance."),console.log(c);for(let u=0;u<i.length;u++)console.log(Array.prototype.slice.call(i[u].dataSync()).slice(0,l));return[a];default:throw TypeError(`Node type ${r.op} is not implemented`)}};var hf=class{get id(){return this.handle.id}constructor(t,e){this.keyDType=t,this.valueDType=e,this.handle=ct(0),this.tensorMap=new Map,De(this.handle)}clearAndClose(){this.tensorMap.forEach(t=>t.dispose()),this.tensorMap.clear(),this.handle.dispose()}size(){return this.tensorMap.size}tensorSize(){return ct(this.size(),"int32")}async import(t,e){this.checkKeyAndValueTensor(t,e);let o=await t.data();return this.tensorMap.forEach(n=>n.dispose()),this.tensorMap.clear(),dt(()=>{let n=er(e),s=o.length,a=n.length;y.assert(s===a,()=>`The number of elements doesn't match, keys has ${s} elements, the values has ${a} elements.`);for(let i=0;i<s;i++){let c=o[i],l=n[i];De(l),this.tensorMap.set(c,l)}return this.handle})}async find(t,e){this.checkKeyAndValueTensor(t,e);let o=await t.data();return dt(()=>{let n=[];for(let s=0;s<o.length;s++){let a=o[s],i=this.findWithDefault(a,e);n.push(i)}return ke(n)})}findWithDefault(t,e){let o=this.tensorMap.get(t);return o??e}checkKeyAndValueTensor(t,e){if(t.dtype!==this.keyDType)throw new Error(`Expect key dtype ${this.keyDType}, but got ${t.dtype}`);if(e.dtype!==this.valueDType)throw new Error(`Expect value dtype ${this.valueDType}, but got ${e.dtype}`)}};var BE=async(r,t,e,o)=>{switch(r.op){case"HashTable":case"HashTableV2":{let n=o.getHashTableHandleByName(r.name);if(n!=null)return[n];{let s=C("keyDType",r,t,e),a=C("valueDType",r,t,e),i=new hf(s,a);return o.addHashTable(r.name,i),[i.handle]}}case"InitializeTable":case"InitializeTableV2":case"LookupTableImport":case"LookupTableImportV2":{let n=C("tableHandle",r,t,e,o),s=C("keys",r,t,e),a=C("values",r,t,e);return[await o.getHashTableById(n.id).import(s,a)]}case"LookupTableFind":case"LookupTableFindV2":{let n=C("tableHandle",r,t,e,o),s=C("keys",r,t,e),a=C("defaultValue",r,t,e);return[await o.getHashTableById(n.id).find(s,a)]}case"LookupTableSize":case"LookupTableSizeV2":{let n=C("tableHandle",r,t,e,o);return[o.getHashTableById(n.id).tensorSize()]}default:throw TypeError(`Node type ${r.op} is not implemented`)}};var VE=(r,t,e,o=Tt)=>{switch(r.op){case"ResizeBilinear":{let n=C("images",r,t,e),s=C("size",r,t,e),a=C("alignCorners",r,t,e),i=C("halfPixelCenters",r,t,e);return[o.image.resizeBilinear(n,[s[0],s[1]],a,i)]}case"ResizeNearestNeighbor":{let n=C("images",r,t,e),s=C("size",r,t,e),a=C("alignCorners",r,t,e),i=C("halfPixelCenters",r,t,e);return[o.image.resizeNearestNeighbor(n,[s[0],s[1]],a,i)]}case"CropAndResize":{let n=C("image",r,t,e),s=C("boxes",r,t,e),a=C("boxInd",r,t,e),i=C("cropSize",r,t,e),c=C("method",r,t,e),l=C("extrapolationValue",r,t,e);return[o.image.cropAndResize(n,s,a,i,c,l)]}case"ImageProjectiveTransformV3":{let n=C("images",r,t,e),s=C("transforms",r,t,e),a=C("outputShape",r,t,e),i=C("fillValue",r,t,e),c=C("interpolation",r,t,e),l=C("fillMode",r,t,e);return[o.image.transform(n,s,c.toLowerCase(),l.toLowerCase(),i,a)]}default:throw TypeError(`Node type ${r.op} is not implemented`)}};var ME=(r,t,e,o=Tt)=>{switch(r.op){case"Equal":return[o.equal(C("a",r,t,e),C("b",r,t,e))];case"NotEqual":return[o.notEqual(C("a",r,t,e),C("b",r,t,e))];case"Greater":return[o.greater(C("a",r,t,e),C("b",r,t,e))];case"GreaterEqual":return[o.greaterEqual(C("a",r,t,e),C("b",r,t,e))];case"Less":return[o.less(C("a",r,t,e),C("b",r,t,e))];case"LessEqual":return[o.lessEqual(C("a",r,t,e),C("b",r,t,e))];case"LogicalAnd":return[o.logicalAnd(C("a",r,t,e),C("b",r,t,e))];case"LogicalNot":return[o.logicalNot(C("a",r,t,e))];case"LogicalOr":return[o.logicalOr(C("a",r,t,e),C("b",r,t,e))];case"Select":case"SelectV2":return[o.where(C("condition",r,t,e),C("a",r,t,e),C("b",r,t,e))];case"BitwiseAnd":return[o.bitwiseAnd(C("a",r,t,e),C("b",r,t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};var zE=(r,t,e,o=Tt)=>{switch(r.op){case"BatchMatMul":case"BatchMatMulV2":case"MatMul":return[o.matMul(C("a",r,t,e),C("b",r,t,e),C("transposeA",r,t,e),C("transposeB",r,t,e))];case"Einsum":return[o.einsum(C("equation",r,t,e),...C("tensors",r,t,e))];case"Transpose":return[o.transpose(C("x",r,t,e),C("perm",r,t,e))];case"_FusedMatMul":let[n,s]=C("fusedOps",r,t,e),a=n==="biasadd",i=s==="prelu",c=C("numArgs",r,t,e),l=C("leakyreluAlpha",r,t,e);if(a){if(i&&c!==2)throw new Error("Fused MatMul with BiasAdd and Prelu must have two extra arguments: bias and alpha.");if(!i&&c!==1)throw new Error("Fused MatMul with BiasAdd must have one extra argument: bias.")}let[u,p]=C("args",r,t,e);return[o.fused.matMul({a:C("a",r,t,e),b:C("b",r,t,e),transposeA:C("transposeA",r,t,e),transposeB:C("transposeB",r,t,e),bias:u,activation:s,preluActivationWeights:p,leakyreluAlpha:l})];case"MatrixBandPart":return[o.linalg.bandPart(C("a",r,t,e),C("numLower",r,t,e),C("numUpper",r,t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};var WE=(r,t,e,o=Tt)=>{switch(r.op){case"EuclideanNorm":return[o.euclideanNorm(C("x",r,t,e),C("axis",r,t,e),C("keepDims",r,t,e))];case"FusedBatchNorm":case"FusedBatchNormV2":return[o.batchNorm(C("x",r,t,e),C("mean",r,t,e),C("variance",r,t,e),C("offset",r,t,e),C("scale",r,t,e),C("epsilon",r,t,e))];case"FusedBatchNormV3":return[o.batchNorm(C("x",r,t,e),C("mean",r,t,e),C("variance",r,t,e),C("offset",r,t,e),C("scale",r,t,e),C("epsilon",r,t,e))];case"LRN":return[o.localResponseNormalization(C("x",r,t,e),C("radius",r,t,e),C("bias",r,t,e),C("alpha",r,t,e),C("beta",r,t,e))];case"Softmax":return[o.softmax(C("x",r,t,e))];case"LogSoftmax":return[o.logSoftmax(C("x",r,t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};var GE=(r,t,e,o=Tt)=>{switch(r.op){case"RaggedGather":{let{outputNestedSplits:n,outputDenseValues:s}=o.raggedGather(C("paramsNestedSplits",r,t,e),C("paramsDenseValues",r,t,e),C("indices",r,t,e),C("outputRaggedRank",r,t,e));return n.concat(s)}case"RaggedRange":{let{rtNestedSplits:n,rtDenseValues:s}=o.raggedRange(C("starts",r,t,e),C("limits",r,t,e),C("splits",r,t,e));return[n,s]}case"RaggedTensorToTensor":return[o.raggedTensorToTensor(C("shape",r,t,e),C("values",r,t,e),C("defaultValue",r,t,e),C("rowPartitionTensors",r,t,e),C("rowPartitionTypes",r,t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};var UE=(r,t,e,o=Tt)=>{switch(r.op){case"Max":{let i=C("axis",r,t,e),c=C("keepDims",r,t,e);return[o.max(C("x",r,t,e),i,c)]}case"Mean":{let i=C("axis",r,t,e),c=C("keepDims",r,t,e);return[o.mean(C("x",r,t,e),i,c)]}case"Min":{let i=C("axis",r,t,e),c=C("keepDims",r,t,e);return[o.min(C("x",r,t,e),i,c)]}case"Sum":{let i=C("axis",r,t,e),c=C("keepDims",r,t,e);return[o.sum(C("x",r,t,e),i,c)]}case"All":{let i=C("axis",r,t,e),c=C("keepDims",r,t,e);return[o.all(C("x",r,t,e),i,c)]}case"Any":{let i=C("axis",r,t,e),c=C("keepDims",r,t,e);return[o.any(C("x",r,t,e),i,c)]}case"ArgMax":{let i=C("axis",r,t,e);return[o.argMax(C("x",r,t,e),i)]}case"ArgMin":{let i=C("axis",r,t,e);return[o.argMin(C("x",r,t,e),i)]}case"Prod":{let i=C("axis",r,t,e),c=C("keepDims",r,t,e);return[o.prod(C("x",r,t,e),i,c)]}case"Cumprod":{let i=C("axis",r,t,e),c=C("exclusive",r,t,e),l=C("reverse",r,t,e);return[o.cumprod(C("x",r,t,e),i,c,l)]}case"Cumsum":{let i=C("axis",r,t,e),c=C("exclusive",r,t,e),l=C("reverse",r,t,e);return[o.cumsum(C("x",r,t,e),i,c,l)]}case"Bincount":let n=C("x",r,t,e),s=C("weights",r,t,e),a=C("size",r,t,e);return[o.bincount(n,s,a)];case"DenseBincount":{let i=C("x",r,t,e),c=C("weights",r,t,e),l=C("size",r,t,e),u=C("binaryOutput",r,t,e);return[o.denseBincount(i,c,l,u)]}default:throw TypeError(`Node type ${r.op} is not implemented`)}};var HE=(r,t,e,o=Tt)=>{switch(r.op){case"ConcatV2":case"Concat":{let n=C("n",r,t,e),s=C("axis",r,t,e),a=C("tensors",r,t,e);return a=a.slice(0,n),[o.concat(a,s)]}case"Gather":{let n=C("x",r,t,e),s=C("indices",r,t,e);return[o.gather(n,o.cast(s,"int32"),0)]}case"GatherV2":{let n=C("axis",r,t,e),s=C("batchDims",r,t,e),a=C("x",r,t,e),i=C("indices",r,t,e);return[o.gather(a,o.cast(i,"int32"),n,s)]}case"Reverse":{let n=C("dims",r,t,e),s=[];for(let i=0;i<n.length;i++)n[i]&&s.push(i);let a=C("x",r,t,e);return[o.reverse(a,s)]}case"ReverseV2":{let n=C("axis",r,t,e),s=C("x",r,t,e);return[o.reverse(s,n)]}case"Slice":{let n=C("begin",r,t,e),s=C("size",r,t,e);return[o.slice(C("x",r,t,e),n,s)]}case"StridedSlice":{let n=C("begin",r,t,e),s=C("end",r,t,e),a=C("strides",r,t,e),i=C("beginMask",r,t,e),c=C("endMask",r,t,e),l=C("ellipsisMask",r,t,e),u=C("newAxisMask",r,t,e),p=C("shrinkAxisMask",r,t,e),m=C("x",r,t,e);return[o.stridedSlice(m,n,s,a,i,c,l,u,p)]}case"Pack":return dt(()=>{let n=C("axis",r,t,e),s=C("tensors",r,t,e),a=s[0].shape,i=o.squeeze(s[0]).shape,c=s.map(l=>{let u=y.arraysEqual(l.shape,a);if(!u&&!y.arraysEqual(o.squeeze(l).shape,i))throw new Error("the input tensors shape does not match");return u?l:o.reshape(l,a)});return[o.stack(c,n)]});case"Unpack":{let n=C("axis",r,t,e),s=C("tensor",r,t,e);return o.unstack(s,n)}case"Tile":{let n=C("reps",r,t,e);return[o.tile(C("x",r,t,e),n)]}case"Split":case"SplitV":{let n=C("axis",r,t,e),s=C("numOrSizeSplits",r,t,e),a=C("x",r,t,e);return o.split(a,s,n)}case"ScatterNd":{let n=C("indices",r,t,e),s=C("values",r,t,e),a=C("shape",r,t,e);return[o.scatterND(n,s,a)]}case"GatherNd":{let n=C("x",r,t,e),s=C("indices",r,t,e);return[o.gatherND(n,s)]}case"SparseToDense":{let n=C("sparseIndices",r,t,e),s=C("outputShape",r,t,e),a=C("sparseValues",r,t,e),i=C("defaultValue",r,t,e);return[o.sparseToDense(n,a,s,a.dtype===i.dtype?i:o.cast(i,a.dtype))]}case"TensorScatterUpdate":{let n=C("indices",r,t,e),s=C("values",r,t,e),a=C("tensor",r,t,e);return[o.tensorScatterUpdate(a,n,s)]}default:throw TypeError(`Node type ${r.op} is not implemented`)}};var KE=(r,t,e,o=Tt)=>{switch(r.op){case"SparseFillEmptyRows":{let{outputIndices:n,outputValues:s,emptyRowIndicator:a,reverseIndexMap:i}=o.sparse.sparseFillEmptyRows(C("indices",r,t,e),C("values",r,t,e),C("denseShape",r,t,e),C("defaultValue",r,t,e));return[n,s,a,i]}case"SparseReshape":{let{outputIndices:n,outputShape:s}=o.sparse.sparseReshape(C("inputIndices",r,t,e),C("inputShape",r,t,e),C("newShape",r,t,e));return[n,s]}case"SparseSegmentMean":return[o.sparse.sparseSegmentMean(C("data",r,t,e),C("indices",r,t,e),C("segmentIds",r,t,e))];case"SparseSegmentSum":return[o.sparse.sparseSegmentSum(C("data",r,t,e),C("indices",r,t,e),C("segmentIds",r,t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};var qE=(r,t,e,o=Tt)=>{switch(r.op){case"FFT":return[o.fft(C("x",r,t,e))];case"IFFT":return[o.ifft(C("x",r,t,e))];case"RFFT":return[o.rfft(C("x",r,t,e))];case"IRFFT":return[o.irfft(C("x",r,t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};var jE=(r,t,e,o=Tt)=>{switch(r.op){case"StaticRegexReplace":return[o.string.staticRegexReplace(C("input",r,t,e),C("pattern",r,t,e),C("rewrite",r,t,e),C("replaceGlobal",r,t,e))];case"StringNGrams":{let{nGrams:n,nGramsSplits:s}=o.string.stringNGrams(C("data",r,t,e),C("dataSplits",r,t,e),C("separator",r,t,e),C("nGramWidths",r,t,e),C("leftPad",r,t,e),C("rightPad",r,t,e),C("padWidth",r,t,e),C("preserveShortSequences",r,t,e));return[n,s]}case"StringSplit":{let{indices:n,values:s,shape:a}=o.string.stringSplit(C("input",r,t,e),C("delimiter",r,t,e),C("skipEmpty",r,t,e));return[n,s,a]}case"StringToHashBucketFast":return[o.string.stringToHashBucketFast(C("input",r,t,e),C("numBuckets",r,t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};var XE=(r,t,e,o=Tt)=>{switch(r.op){case"Cast":return[o.cast(C("x",r,t,e),C("dtype",r,t,e))];case"ExpandDims":{let n=C("axis",r,t,e);return[o.expandDims(C("x",r,t,e),n)]}case"Squeeze":{let n=C("axis",r,t,e);return[o.squeeze(C("x",r,t,e),n)]}case"Reshape":return[o.reshape(C("x",r,t,e),C("shape",r,t,e))];case"EnsureShape":return[o.ensureShape(C("x",r,t,e),C("shape",r,t,e))];case"MirrorPad":return[o.mirrorPad(C("x",r,t,e),C("padding",r,t,e),C("mode",r,t,e))];case"PadV2":case"Pad":return[o.pad(C("x",r,t,e),C("padding",r,t,e),C("constantValue",r,t,e))];case"SpaceToBatchND":{let n=C("blockShape",r,t,e),s=C("paddings",r,t,e);return[o.spaceToBatchND(C("x",r,t,e),n,s)]}case"BatchToSpaceND":{let n=C("blockShape",r,t,e),s=C("crops",r,t,e);return[o.batchToSpaceND(C("x",r,t,e),n,s)]}case"DepthToSpace":{let n=C("blockSize",r,t,e),s=C("dataFormat",r,t,e).toUpperCase();return[o.depthToSpace(C("x",r,t,e),n,s)]}case"BroadcastTo":return[o.broadcastTo(C("x",r,t,e),C("shape",r,t,e))];case"BroadcastArgs":return[o.broadcastArgs(C("s0",r,t,e),C("s1",r,t,e))];default:throw TypeError(`Node type ${r.op} is not implemented`)}};function Eg(r,t,e,o,n=dt){let s=((a,i,c)=>{switch(a.category){case"arithmetic":return n(()=>TE(a,i,c));case"basic_math":return n(()=>IE(a,i,c));case"control":return AE(a,i,c);case"convolution":return n(()=>_E(a,i,c));case"creation":return n(()=>FE(a,i,c));case"dynamic":return OE(a,i,c);case"evaluation":return n(()=>PE(a,i,c));case"image":return n(()=>VE(a,i,c));case"graph":return n(()=>LE(a,i,c));case"logical":return n(()=>ME(a,i,c));case"matrices":return n(()=>zE(a,i,c));case"normalization":return n(()=>WE(a,i,c));case"ragged":return n(()=>GE(a,i,c));case"reduction":return n(()=>UE(a,i,c));case"slice_join":return n(()=>HE(a,i,c));case"sparse":return n(()=>KE(a,i,c));case"spectral":return n(()=>qE(a,i,c));case"string":return n(()=>jE(a,i,c));case"transformation":return n(()=>XE(a,i,c));case"hash_table":return BE(a,i,c,o);case"custom":let l=Jm(a.op);if(l&&l.customExecutor)return l.customExecutor(new mf(a,i,c));throw TypeError(`Custom op ${a.op} is not registered.`);default:throw TypeError(`Unknown op '${a.op}'. File an issue at github.com/tensorflow/tfjs/issues so we can add it, or register a custom execution with tf.registerOp()`)}})(r,t,e);return y.isPromise(s)?s.then(a=>[].concat(a)):[].concat(s)}var ol=class{constructor(t={},e={},o={},n={},s){this.weightMap=t,this.tensorArrayMap=e,this.tensorListMap=o,this.functionMap=n,this.parseNodeNameCache=s,this.rootContext={id:0,frameName:"",iterationId:0},this.contexts=[this.rootContext],this.lastId=0,this.generateCurrentContextIds()}newFrame(t,e){return{id:t,frameName:e,iterationId:0}}set currentContext(t){this.contexts!==t&&(this.contexts=t,this.generateCurrentContextIds())}get currentContext(){return this.contexts}get currentContextId(){return this._currentContextIds[0]}get currentContextIds(){return this._currentContextIds}generateCurrentContextIds(){let t=[];for(let e=0;e<this.contexts.length-1;e++){let o=this.contexts.slice(0,this.contexts.length-e);t.push(this.contextIdforContexts(o))}t.push(""),this._currentContextIds=t}contextIdforContexts(t){return t?t.map(e=>e.id===0&&e.iterationId===0?"":`${e.frameName}-${e.iterationId}`).join("/"):""}enterFrame(t){this.contexts&&(this.lastId++,this.contexts=this.contexts.slice(),this.contexts.push(this.newFrame(this.lastId,t)),this._currentContextIds.unshift(this.contextIdforContexts(this.contexts)))}exitFrame(){if(this.contexts&&this.contexts.length>1)this.contexts=this.contexts.slice(),this.contexts.splice(-1),this.currentContextIds.shift();else throw new Error("Cannot exit frame, the context is empty")}nextIteration(){if(this.contexts&&this.contexts.length>0){this.contexts=this.contexts.slice(),this.lastId++;let t=Object.assign({},this.contexts[this.contexts.length-1]);t.iterationId+=1,t.id=this.lastId,this.contexts.splice(-1,1,t),this._currentContextIds.splice(0,1,this.contextIdforContexts(this.contexts))}else throw new Error("Cannot increase frame iteration, the context is empty")}getWeight(t){return this.weightMap[t]}addTensorArray(t){this.tensorArrayMap[t.id]=t}getTensorArray(t){return this.tensorArrayMap[t]}addTensorList(t){this.tensorListMap[t.id]=t}getTensorList(t){return this.tensorListMap[t]}dispose(t){for(let e in this.tensorArrayMap)this.tensorArrayMap[e].clearAndClose(t);for(let e in this.tensorListMap)this.tensorListMap[e].clearAndClose(t)}};function $g(r,t,e,o){let n=new Set,s=[],a=null,i=null,c=new Set,l=new Set(Object.keys(r).map(m=>Ee(m)[0]));o=o||[];let u=new Set(o.map(m=>Ee(m.name)[0])),p=[...t];for(;p.length>0;){let m=p.pop();if((zo(m)||NU(m)||TU(m))&&a==null&&(a=m,i=a.children.map(f=>f.name).filter(f=>n.has(f))),n.add(m.name),e[m.name]==null&&!l.has(m.name)&&!u.has(m.name)){if(m.inputs.length===0){s.push(m.name);continue}m.inputs.forEach(f=>{c.has(f.name)||(c.add(f.name),p.push(f))})}}return{inputs:r,outputs:t,usedNodes:n,missingInputs:s,dynamicNode:a,syncInputs:i}}function YE(r,t){let{usedNodes:e,inputs:o}=t,n=Object.keys(o).map(h=>Ee(h)[0]).map(h=>r.nodes[h]),s=r.initNodes||[],a=h=>e.has(typeof h=="string"?h:h.name);function i(h){return[...new Map(h.map(x=>[x.name,x])).values()]}let c=i([...n,...r.weights,...s]).filter(a),l=i([...c,...Object.values(r.nodes)]).filter(a),u=new Map(l.map(h=>[h.name,h])),p={};for(let h of l){p[h.name]=p[h.name]||0;for(let x of h.children)a(x)||(p[x.name]=Number.POSITIVE_INFINITY),p[x.name]=(p[x.name]||0)+1}let m=Object.entries(p).filter(([,h])=>h===0).map(([h])=>h),f=[...m];for(;m.length>0;){let h=m.pop(),x=u.get(h);for(let b of x.children.filter(a))--p[b.name]===0&&(f.push(b.name),m.push(b.name))}let d=f.map(h=>u.get(h)),g=yU(d,c);return bU(g,c),g}function yU(r,t){let e=new Map(r.map(a=>[a.name,a])),o=t.map(a=>a.name),n=new Set(o);for(;o.length>0;){let a=o.pop(),i=e.get(a);for(let c of i.children)!e.has(c.name)||n.has(c.name)||(n.add(c.name),o.push(c.name))}return r.filter(a=>n.has(a.name))}var Ji=class extends Error{constructor(t){super(`NodesExecutionOrderError: ${t}`)}};function bU(r,t){let e=new Map(r.map((i,c)=>[i.name,c])),o=new Set(t.map(i=>i.name)),n=i=>o.has(typeof i=="string"?i:i.name),s=new Set(r.map(i=>i.name)),a=i=>s.has(typeof i=="string"?i:i.name);for(let i of r){for(let c of i.children.filter(a)){if(!e.has(c.name))throw new Ji(`Child ${c.name} of node ${i.name} is unreachable.`);if(e.get(i.name)>e.get(c.name))throw new Ji(`Node ${i.name} is scheduled to run after its child ${c.name}.`)}if(!n(i))for(let c of i.inputs){if(!e.has(c.name))throw new Ji(`Input ${c.name} of node ${i.name} is unreachable.`);if(e.get(c.name)>e.get(i.name))throw new Ji(`Node ${i.name} is scheduled to run before its input ${c.name}.`)}}}function ZE(r){let t=new Map(r.map((i,c)=>[i.name,c])),e=Number.MAX_SAFE_INTEGER,o=r.map((i,c)=>zo(i)?e:c),n=i=>{let c=o[t.get(i.name)];return c??-1},s=r.map((i,c)=>i.children.map(n).reduce((l,u)=>Math.max(l,u),o[c])),a=new Map;for(let i=0;i<r.length;++i){let c=s[i];if(c===e)continue;let l=r[i],u=r[c];a.has(u.name)||a.set(u.name,[]),a.get(u.name).push(l)}return a}var CU=new Set(["Switch","Merge","Enter","Exit","NextIteration","StatelessIf","StatelessWhile","if","While"]),SU=new Set(["NonMaxSuppressionV2","NonMaxSuppressionV3","NonMaxSuppressionV5","Where"]),wU=new Set(["HashTable","HashTableV2","LookupTableImport","LookupTableImportV2","LookupTableFind","LookupTableFindV2","LookupTableSize","LookupTableSizeV2"]);function zo(r){return CU.has(r.op)}function NU(r){return SU.has(r.op)}function TU(r){return wU.has(r.op)}var nl=class r{get weightIds(){return this.parent?this.parent.weightIds:this._weightIds}get functionExecutorMap(){return this.parent?this.parent.functionExecutorMap:this._functionExecutorMap}get weightMap(){return this.parent?this.parent.weightMap:this._weightMap}set weightMap(t){let e=Object.keys(t).map(o=>t[o].map(n=>n.id));this._weightIds=[].concat(...e),this._weightMap=t}set resourceManager(t){this._resourceManager=t}get inputs(){return this._inputs.map(t=>({name:t.name,shape:t.attrParams.shape?t.attrParams.shape.value:void 0,dtype:t.attrParams.dtype?t.attrParams.dtype.value:void 0}))}get outputs(){return this._outputs.map(t=>({name:t.name,shape:t.attrParams.shape?t.attrParams.shape.value:void 0,dtype:t.attrParams.dtype?t.attrParams.dtype.value:void 0}))}get inputNodes(){return this._inputs.map(t=>t.signatureKey||t.name)}get outputNodes(){return this._outputs.map(t=>{let e=t.signatureKey||t.name;return t.defaultOutput?`${e}:${t.defaultOutput}`:e})}get functions(){return Object.keys(this._functions).reduce((t,e)=>(t[e]=this._functions[e].signature,t),{})}constructor(t,e){this.graph=t,this.parent=e,this.compiledMap=new Map,this.parseNodeNameCache=new Map,this._weightMap={},this.SEPARATOR=",",this._functions={},this._functionExecutorMap={},this.keepIntermediateTensors=!1,this._outputs=t.outputs,this._inputs=t.inputs,this._initNodes=t.initNodes,this._signature=t.signature,this._functions=t.functions,t.functions!=null&&Object.keys(t.functions).forEach(o=>{this._functionExecutorMap[o]=new r(t.functions[o],this)})}getCompilationKey(t,e){let o=t.map(s=>s.name).sort(),n=e.map(s=>s.name).sort();return o.join(this.SEPARATOR)+"--"+n.join(this.SEPARATOR)}compile(t,e){let o=$g(t,e,this.weightMap,this._initNodes),{missingInputs:n,dynamicNode:s,syncInputs:a}=o;if(s!=null)throw new Error(`This execution contains the node '${s.name}', which has the dynamic op '${s.op}'. Please use model.executeAsync() instead. Alternatively, to avoid the dynamic ops, specify the inputs [${a}]`);if(n.length>0){let l=e.map(p=>p.name),u=Object.keys(t);throw new Error(`Cannot compute the outputs [${l}] from the provided inputs [${u}]. Missing the following inputs: [${n}]`)}let i=YE(this.graph,o),c=ZE(i);return{orderedNodes:i,nodeLiveUntilMap:c}}cloneAndKeepTensor(t){if(t==null)return null;let e=t.clone();return De(e),e}cloneTensorList(t){return t?t.map(o=>this.cloneAndKeepTensor(o)):null}cloneTensorMap(t){return Object.fromEntries(Object.entries(t).map(([e,o])=>[e,this.cloneTensorList(o)]))}execute(t,e){this.disposeIntermediateTensors(),t=this.mapInputs(t);let o=Object.keys(t).sort();this.checkInputs(t),this.checkInputShapeAndType(t),e=this.mapOutputs(e),this.checkOutputs(e);let n=o.map(m=>this.graph.nodes[Ee(m)[0]]),s=e.map(m=>Ee(m)[0]),a=new Set(s),i=s.map(m=>this.graph.nodes[m]);i.length===0&&(i=this._outputs);let c=this.getCompilationKey(n,i),l=this.compiledMap.get(c);l==null&&(l=this.compile(t,i),this.compiledMap.set(c,l));try{this.keepIntermediateTensors=D().getBool("KEEP_INTERMEDIATE_TENSORS")}catch(m){this.keepIntermediateTensors=!1,console.warn(m.message)}let u={},p={};return dt(()=>{let m=new ol(this.weightMap,u,p,this.functionExecutorMap,this.parseNodeNameCache),f=Object.assign({},this.weightMap);this.keepIntermediateTensors&&(this.clonedTensorsMap=this.cloneTensorMap(this.weightMap)),Object.keys(t).forEach(x=>{let[b,N]=Ee(x,m),w=[];w[N]=t[x],f[b]=w,this.keepIntermediateTensors&&(this.clonedTensorsMap[b]=this.cloneTensorList(w))});let d=this.getFrozenTensorIds(f),{orderedNodes:g,nodeLiveUntilMap:h}=l;for(let x of g){if(f[x.name])continue;let b=Eg(x,f,m,this._resourceManager);if(y.isPromise(b))throw new Error(`The execution of the op '${x.op}' returned a promise. Please use model.executeAsync() instead.`);f[x.name]=b,this.keepIntermediateTensors&&(this.clonedTensorsMap[x.name]=this.cloneTensorList(b)),this.checkTensorForDisposalWithNodeLiveUntilInfo(x,f,m,d,a,h.get(x.name))}return this.parent==null&&m.dispose(d),e.map(x=>re(x,f,m))})}getFrozenTensorIds(t){let e=[].concat.apply([],Object.keys(t).map(o=>t[o]).map(o=>o.map(n=>n.id)));return new Set(e)}checkTensorForDisposal(t,e,o,n,s,a,i){if(!(zo(e)||a.has(t))){for(let c of o[t])c!=null&&(i[c.id]=(i[c.id]||0)+e.children.length);for(let c of e.inputs){if(zo(c))continue;let l=ag(c.name,o,n);if(l!=null)for(let u of l){if(!u||u.kept||s.has(u.id))continue;let p=i[u.id];p===1?(u.dispose(),delete i[u.id]):p!=null&&i[u.id]--}}}}checkTensorForDisposalWithNodeLiveUntilInfo(t,e,o,n,s,a){function i(c){return zo(c)||s.has(c.name)}if(!(zo(t)||a==null))for(let c of a){if(i(c))continue;let l=ag(c.name,e,o);for(let u of l)!u||u.kept||n.has(u.id)||u.dispose()}}async executeAsync(t,e){return this._executeAsync(t,e)}disposeIntermediateTensors(){this.clonedTensorsMap&&(Object.values(this.clonedTensorsMap).forEach(t=>{for(let e of t)e&&!e.isDisposed&&e.dispose()}),this.clonedTensorsMap=null)}getIntermediateTensors(){return this.clonedTensorsMap}async _executeAsync(t,e,o=!1,n={},s={}){this.disposeIntermediateTensors(),o||(t=this.mapInputs(t),this.checkInputs(t),this.checkInputShapeAndType(t),e=this.mapOutputs(e),this.checkOutputs(e));try{this.keepIntermediateTensors=D().getBool("KEEP_INTERMEDIATE_TENSORS")}catch(m){this.keepIntermediateTensors=!1,console.warn(m.message)}let a=new ol(this.weightMap,n,s,this.functionExecutorMap,this.parseNodeNameCache);this.keepIntermediateTensors&&(this.clonedTensorsMap=this.cloneTensorMap(this.weightMap));let i=await this.executeWithControlFlow(t,a,e,o),c=e.map(m=>re(m,i,a)),l=c.map(m=>m.id),u=Object.keys(t).map(m=>t[m].id),p=new Set([...l,...u,...this.weightIds]);return Object.values(i).forEach(m=>{m.forEach(f=>{f&&!f.isDisposed&&!p.has(f.id)&&f.dispose()})}),this.parent==null&&a.dispose(p),c}async executeFunctionAsync(t,e,o){let n=t.reduce((s,a,i)=>(s[this.inputs[i].name]=a,s),{});return this._executeAsync(n,this.outputNodes,!0,e,o)}async executeWithControlFlow(t,e,o,n){let s=Object.keys(t),a=s.map(w=>this.graph.nodes[Ee(w)[0]]),i=o.map(w=>Ee(w)[0]),c=new Set(i),l=i.map(w=>this.graph.nodes[w]);l.length===0&&(l=this._outputs);let{usedNodes:u,missingInputs:p,dynamicNode:m,syncInputs:f}=$g(t,l,this.weightMap,this._initNodes),d=[...a,...this.graph.weights,...this._initNodes||[]].map(w=>({node:w,contexts:e.currentContext})),g=Object.assign({},this.weightMap);Object.keys(t).forEach(w=>{let[E,$]=Ee(w),R=[];R[$]=t[w],g[E]=R});let h={},x=this.getFrozenTensorIds(g),b={};for(;d.length>0;){let w=this.processStack(a,d,e,g,b,x,c,h,u);await Promise.all(w)}m==null&&!n&&console.warn("This model execution did not contain any nodes with control flow or dynamic output shapes. You can use model.execute() instead.");let N=l.filter(w=>!zo(w)&&!re(w.name,g,e)).map(w=>w.name);if(N.length>0){let w="";throw m!=null&&(w=`Alternatively, to avoid the dynamic ops, use model.execute() and specify the inputs [${f}]`),new Error(`Cannot compute the outputs [${N}] from the provided inputs [${s}]. Consider providing the following inputs: [${p}]. ${w}`)}return g}processStack(t,e,o,n,s,a,i,c,l){let u=[];for(;e.length>0;){let p=e.pop();o.currentContext=p.contexts;let m="";if(p.node.op==="Enter"&&C("isConstant",p.node,n,o)&&([m]=Ir(p.node.name,o)),n[p.node.name]==null){let f=Eg(p.node,n,o,this._resourceManager);m||([m]=Ir(p.node.name,o));let d=o.currentContext;y.isPromise(f)?u.push(f.then(g=>(n[m]=g,this.keepIntermediateTensors&&(this.clonedTensorsMap[m]=this.cloneTensorList(g)),o.currentContext=d,this.checkTensorForDisposal(m,p.node,n,o,a,i,c),this.processChildNodes(p.node,e,o,n,s,l),g))):(n[m]=f,this.keepIntermediateTensors&&(this.clonedTensorsMap[m]=this.cloneTensorList(f)),this.checkTensorForDisposal(m,p.node,n,o,a,i,c),this.processChildNodes(p.node,e,o,n,s,l))}else this.processChildNodes(p.node,e,o,n,s,l)}return u}processChildNodes(t,e,o,n,s,a){t.children.forEach(i=>{let[c]=Ir(i.name,o);s[c]||!a.has(i.name)||(i.op==="Merge"?i.inputNames.some(l=>!!re(l,n,o))&&(s[c]=!0,e.push({contexts:o.currentContext,node:i})):i.inputNames.every(l=>!!re(l,n,o))&&(s[c]=!0,e.push({contexts:o.currentContext,node:i})))})}dispose(){Object.keys(this.weightMap).forEach(t=>this.weightMap[t].forEach(e=>e.dispose()))}checkInputShapeAndType(t){Object.keys(t).forEach(e=>{let o=t[e],[n]=Ee(e),s=this.graph.nodes[n];if(s.attrParams.shape&&s.attrParams.shape.value){let a=s.attrParams.shape.value,i=a.length===o.shape.length&&o.shape.every((c,l)=>a[l]===-1||a[l]===c);y.assert(i,()=>`The shape of dict['${s.name}'] provided in model.execute(dict) must be [${a}], but was [${o.shape}]`)}s.attrParams.dtype&&s.attrParams.dtype.value&&y.assert(o.dtype===s.attrParams.dtype.value,()=>`The dtype of dict['${s.name}'] provided in model.execute(dict) must be ${s.attrParams.dtype.value}, but was ${o.dtype}`)})}mapInputs(t){var e,o;let n={};for(let s in t){let a=(o=(e=this._signature)===null||e===void 0?void 0:e.inputs)===null||o===void 0?void 0:o[s];a!=null?n[a.name]=t[s]:n[s]=t[s]}return n}checkInputs(t){let e=Object.keys(t).filter(o=>{let[n]=Ee(o);return this.graph.nodes[n]==null});if(e.length>0)throw new Error(`The dict provided in model.execute(dict) has keys: [${e}] that are not part of graph`)}mapOutputs(t){return t.map(e=>{var o,n;let s=(n=(o=this._signature)===null||o===void 0?void 0:o.outputs)===null||n===void 0?void 0:n[e];return s!=null?s.name:e},{})}checkOutputs(t){t.forEach(e=>{let[o]=Ee(e);if(!this.graph.nodes[o])throw new Error(`The output '${e}' is not found in the graph`)})}};var gf=class{constructor(t={},e={}){this.hashTableNameToHandle=t,this.hashTableMap=e}addHashTable(t,e){this.hashTableNameToHandle[t]=e.handle,this.hashTableMap[e.id]=e}getHashTableHandleByName(t){return this.hashTableNameToHandle[t]}getHashTableById(t){return this.hashTableMap[t]}dispose(){for(let t in this.hashTableMap)this.hashTableMap[t].clearAndClose(),delete this.hashTableMap[t];for(let t in this.hashTableNameToHandle)this.hashTableNameToHandle[t].dispose(),delete this.hashTableNameToHandle[t]}};var IU="?tfjs-format=file",vU="model.json",xf=class{get modelVersion(){return this.version}get inputNodes(){return this.executor.inputNodes}get outputNodes(){return this.executor.outputNodes}get inputs(){return this.executor.inputs}get outputs(){return this.executor.outputs}get weights(){return this.executor.weightMap}get metadata(){return this.artifacts.userDefinedMetadata}get modelSignature(){return this.signature}get modelStructuredOutputKeys(){return this.structuredOutputKeys}constructor(t,e={},o=Ac){this.modelUrl=t,this.loadOptions=e,this.version="n/a",this.io=o,e==null&&(this.loadOptions={}),this.resourceManager=new gf}findIOHandler(){let t=this.modelUrl;if(t.load!=null)this.handler=t;else if(this.loadOptions.requestInit!=null)this.handler=this.io.browserHTTPRequest(t,this.loadOptions);else{let e=this.io.getLoadHandlers(t,this.loadOptions);if(e.length===0)e.push(this.io.browserHTTPRequest(t,this.loadOptions));else if(e.length>1)throw new Error(`Found more than one (${e.length}) load handlers for URL '${[t]}'`);this.handler=e[0]}}load(){if(this.findIOHandler(),this.handler.load==null)throw new Error("Cannot proceed with model loading because the IOHandler provided does not have the `load` method implemented.");let t=this.handler.load();return y.isPromise(t)?t.then(e=>e.getWeightStream==null?this.loadSync(e):this.loadStreaming(e)):this.loadSync(t)}loadSync(t){let e=this.io.decodeWeights(t.weightData,t.weightSpecs);return this.loadWithWeightMap(t,e)}async loadStreaming(t){if(t.getWeightStream==null)throw new Error("Model artifacts missing streamWeights function");let e=await Al(t.getWeightStream(),t.weightSpecs);return this.loadWithWeightMap(t,e)}loadWithWeightMap(t,e){this.artifacts=t;let o=this.artifacts.modelTopology,n=this.artifacts.signature;if(this.artifacts.userDefinedMetadata!=null){let s=this.artifacts.userDefinedMetadata;s.signature!=null&&(n=s.signature),s.structuredOutputKeys!=null&&(this.structuredOutputKeys=s.structuredOutputKeys)}if(this.signature=n,this.version=`${o.versions.producer}.${o.versions.minConsumer}`,this.executor=new nl(rl.Instance.transformGraph(o,this.signature)),this.executor.weightMap=this.convertTensorMapToTensorsMap(e),this.executor.resourceManager=this.resourceManager,t.modelInitializer!=null&&t.modelInitializer.node!=null){let s=rl.Instance.transformGraph(t.modelInitializer);this.initializer=new nl(s),this.initializer.weightMap=this.executor.weightMap,this.initializer.resourceManager=this.resourceManager,this.initializerSignature=t.initializerSignature}return!0}async save(t,e){if(typeof t=="string"){let o=this.io.getSaveHandlers(t);if(o.length===0)throw new Error(`Cannot find any save handlers for URL '${t}'`);if(o.length>1)throw new Error(`Found more than one (${o.length}) save handlers for URL '${t}'`);t=o[0]}if(t.save==null)throw new Error("GraphModel.save() cannot proceed because the IOHandler provided does not have the `save` attribute defined.");return t.save(this.artifacts)}addStructuredOutputNames(t){if(this.structuredOutputKeys){let e=t instanceof qt?[t]:t,o={};return e.forEach((n,s)=>o[this.structuredOutputKeys[s]]=n),o}return t}predict(t,e){let o=this.execute(t,this.outputNodes);return this.addStructuredOutputNames(o)}async predictAsync(t,e){let o=await this.executeAsync(t,this.outputNodes);return this.addStructuredOutputNames(o)}normalizeInputs(t){var e;if(!(t instanceof qt)&&!Array.isArray(t)){let s=(e=this.signature)===null||e===void 0?void 0:e.inputs;if(s!=null)for(let a in s){let i=s[a];i.resourceId!=null&&(t[a]=this.resourceIdToCapturedInput[i.resourceId])}return t}t=Array.isArray(t)?t:[t];let o=Object.keys(this.resourceIdToCapturedInput).length;if(t.length+o!==this.inputNodes.length)throw new Error(`Input tensor count mismatch, the graph model has ${this.inputNodes.length-o} non-resource placeholders, while there are ${t.length} input tensors provided.`);let n=0;return this.inputNodes.reduce((s,a)=>{var i,c,l;let u=(l=(c=(i=this.signature)===null||i===void 0?void 0:i.inputs)===null||c===void 0?void 0:c[a])===null||l===void 0?void 0:l.resourceId;return u!=null?s[a]=this.resourceIdToCapturedInput[u]:s[a]=t[n++],s},{})}normalizeOutputs(t){return t=t||this.outputNodes,Array.isArray(t)?t:[t]}executeInitializerGraph(){return this.initializer==null?[]:this.initializerSignature==null?this.initializer.execute({},[]):this.initializer.execute({},Object.keys(this.initializerSignature.outputs))}async executeInitializerGraphAsync(){return this.initializer==null?[]:this.initializerSignature==null?this.initializer.executeAsync({},[]):this.initializer.executeAsync({},Object.keys(this.initializerSignature.outputs))}setResourceIdToCapturedInput(t){if(this.resourceIdToCapturedInput={},this.initializerSignature){let e=this.initializerSignature.outputs,o=Object.keys(e);for(let n=0;n<o.length;n++){let s=o[n],a=e[s];this.resourceIdToCapturedInput[a.resourceId]=t[n]}}}execute(t,e){this.resourceIdToCapturedInput==null&&this.setResourceIdToCapturedInput(this.executeInitializerGraph()),t=this.normalizeInputs(t),e=this.normalizeOutputs(e);let o=this.executor.execute(t,e);return o.length>1?o:o[0]}async executeAsync(t,e){this.resourceIdToCapturedInput==null&&this.setResourceIdToCapturedInput(await this.executeInitializerGraphAsync()),t=this.normalizeInputs(t),e=this.normalizeOutputs(e);let o=await this.executor.executeAsync(t,e);return o.length>1?o:o[0]}getIntermediateTensors(){return this.executor.getIntermediateTensors()}disposeIntermediateTensors(){this.executor.disposeIntermediateTensors()}convertTensorMapToTensorsMap(t){return Object.keys(t).reduce((e,o)=>(e[o]=[t[o]],e),{})}dispose(){this.executor.dispose(),this.initializer&&(this.initializer.dispose(),this.resourceIdToCapturedInput&&jt(this.resourceIdToCapturedInput)),this.resourceManager.dispose()}};async function QE(r,t={},e=Ac){if(r==null)throw new Error("modelUrl in loadGraphModel() cannot be null. Please provide a url or an IOHandler that loads the model");t==null&&(t={}),t.fromTFHub&&typeof r=="string"&&(r=kU(r));let o=new xf(r,t,e);return await o.load(),o}function kU(r){return r.endsWith("/")||(r=r+"/"),`${r}${vU}${IU}`}export{jt as dispose,Jf as getBackend,QE as loadGraphModel,J$ as ready,Cd as tensor4d};
